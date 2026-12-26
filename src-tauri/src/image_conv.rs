use crate::formats::{normalize_ext, resolve_output_dir, unique_output_path, TuningOptions};
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, ImageReader, Rgb, RgbImage};
use lopdf::content::{Content, Operation};
use lopdf::{dictionary, Document, Object, Stream};
use std::fs::File;
use std::io::{BufWriter, Cursor};
use std::path::{Path, PathBuf};

/// Converts a single image between PNG, JPG, WebP, GIF, BMP, TIFF, and ICO using pure Rust.
pub fn convert_image(
    input_path: &Path,
    target_format: &str,
    output_dir: Option<&str>,
    options: &TuningOptions,
) -> Result<PathBuf, String> {
    if !input_path.exists() {
        return Err(format!("Input file not found: {}", input_path.display()));
    }

    let target = normalize_ext(target_format);
    let out_dir = resolve_output_dir(input_path, output_dir)?;
    let stem = input_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("converted");
    let out_path = unique_output_path(&out_dir, stem, &target);

    let reader = ImageReader::open(input_path)
        .map_err(|e| format!("Failed to open image '{}': {}", input_path.display(), e))?
        .with_guessed_format()
        .map_err(|e| format!("Failed to detect image format: {}", e))?;

    let mut img = reader
        .decode()
        .map_err(|e| format!("Failed to decode image '{}': {}", input_path.display(), e))?;

    // Optional max-width downscale preserving aspect ratio
    if let Some(max_w) = options.max_width.filter(|&w| w > 0) {
        if img.width() > max_w {
            let ratio = max_w as f64 / img.width() as f64;
            let new_h = ((img.height() as f64 * ratio).round() as u32).max(1);
            img = img.resize_exact(max_w, new_h, FilterType::Lanczos3);
        }
    }

    let quality = options.image_quality.clamp(1, 100);

    match target.as_str() {
        "jpg" | "jpeg" => {
            let bg = parse_hex_rgb(&options.background_color).unwrap_or([255, 255, 255]);
            let rgb = flatten_to_rgb(&img, bg);
            let file = File::create(&out_path)
                .map_err(|e| format!("Failed to create output file '{}': {}", out_path.display(), e))?;
            let mut writer = BufWriter::new(file);
            let mut encoder = JpegEncoder::new_with_quality(&mut writer, quality);
            encoder
                .encode_image(&DynamicImage::ImageRgb8(rgb))
                .map_err(|e| format!("Failed to encode JPEG: {}", e))?;
        }
        "png" => {
            img.save_with_format(&out_path, ImageFormat::Png)
                .map_err(|e| format!("Failed to encode PNG: {}", e))?;
        }
        "webp" => {
            img.save_with_format(&out_path, ImageFormat::WebP)
                .map_err(|e| format!("Failed to encode WebP: {}", e))?;
        }
        "gif" => {
            img.save_with_format(&out_path, ImageFormat::Gif)
                .map_err(|e| format!("Failed to encode GIF: {}", e))?;
        }
        "bmp" => {
            let rgb = flatten_to_rgb(&img, [255, 255, 255]);
            DynamicImage::ImageRgb8(rgb)
                .save_with_format(&out_path, ImageFormat::Bmp)
                .map_err(|e| format!("Failed to encode BMP: {}", e))?;
        }
        "tiff" | "tif" => {
            img.save_with_format(&out_path, ImageFormat::Tiff)
                .map_err(|e| format!("Failed to encode TIFF: {}", e))?;
        }
        "ico" => {
            // ICO format requires dimensions <= 256x256
            let ico_img = if img.width() > 256 || img.height() > 256 {
                img.resize(256, 256, FilterType::Lanczos3)
            } else {
                img
            };
            ico_img
                .save_with_format(&out_path, ImageFormat::Ico)
                .map_err(|e| format!("Failed to encode ICO: {}", e))?;
        }
        other => {
            return Err(format!("Unsupported target image format: {}", other));
        }
    }

    Ok(out_path)
}

/// Merges one or more image files into a single multi-page PDF document (pure Rust via `lopdf`).
pub fn merge_images_to_pdf(
    image_paths: &[String],
    output_dir: Option<&str>,
    quality: u8,
) -> Result<PathBuf, String> {
    if image_paths.is_empty() {
        return Err("No images provided for PDF merge".to_string());
    }

    let first_path = Path::new(&image_paths[0]);
    let out_dir = resolve_output_dir(first_path, output_dir)?;
    let base_stem = if image_paths.len() == 1 {
        first_path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("merged")
            .to_string()
    } else {
        "merged".to_string()
    };
    let out_path = unique_output_path(&out_dir, &base_stem, "pdf");
    let jpeg_quality = quality.clamp(10, 100);

    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let mut page_ids = Vec::with_capacity(image_paths.len());

    for (idx, path_str) in image_paths.iter().enumerate() {
        let path = Path::new(path_str);
        if !path.exists() {
            return Err(format!("Image not found: {}", path.display()));
        }

        let reader = ImageReader::open(path)
            .map_err(|e| format!("Failed to open '{}': {}", path.display(), e))?
            .with_guessed_format()
            .map_err(|e| format!("Failed to guess format for '{}': {}", path.display(), e))?;
        let img = reader
            .decode()
            .map_err(|e| format!("Failed to decode '{}': {}", path.display(), e))?;

        let rgb = flatten_to_rgb(&img, [255, 255, 255]);
        let width_px = rgb.width();
        let height_px = rgb.height();

        let mut jpeg_bytes = Vec::new();
        {
            let mut cursor = Cursor::new(&mut jpeg_bytes);
            let mut encoder = JpegEncoder::new_with_quality(&mut cursor, jpeg_quality);
            encoder
                .encode_image(&DynamicImage::ImageRgb8(rgb))
                .map_err(|e| format!("Failed to encode page {} as JPEG: {}", idx + 1, e))?;
        }

        // Convert pixels to PDF points assuming 96 DPI (1 px = 0.75 pt)
        let width_pt = (width_px as f32 * 0.75).max(1.0);
        let height_pt = (height_px as f32 * 0.75).max(1.0);

        let image_stream = Stream::new(
            dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => width_px as i64,
                "Height" => height_px as i64,
                "ColorSpace" => "DeviceRGB",
                "BitsPerComponent" => 8,
                "Filter" => "DCTDecode",
            },
            jpeg_bytes,
        );
        let image_id = doc.add_object(image_stream);

        let content = Content {
            operations: vec![
                Operation::new("q", vec![]),
                Operation::new(
                    "cm",
                    vec![
                        width_pt.into(),
                        0.into(),
                        0.into(),
                        height_pt.into(),
                        0.into(),
                        0.into(),
                    ],
                ),
                Operation::new("Do", vec!["Im0".into()]),
                Operation::new("Q", vec![]),
            ],
        };
        let content_bytes = content
            .encode()
            .map_err(|e| format!("Failed to encode PDF page content: {}", e))?;
        let content_id = doc.add_object(Stream::new(dictionary! {}, content_bytes));

        let resources = dictionary! {
            "XObject" => dictionary! {
                "Im0" => image_id,
            },
        };

        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![0.into(), 0.into(), width_pt.into(), height_pt.into()],
            "Contents" => content_id,
            "Resources" => resources,
        });
        page_ids.push(page_id);
    }

    let kids: Vec<Object> = page_ids.iter().map(|&id| id.into()).collect();
    doc.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => kids,
            "Count" => page_ids.len() as i64,
        }),
    );

    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    doc.trailer.set("Root", catalog_id);
    doc.compress();

    doc.save(&out_path)
        .map_err(|e| format!("Failed to save PDF '{}': {}", out_path.display(), e))?;

    Ok(out_path)
}

/// Flattens an image with optional alpha channel onto a solid RGB background.
fn flatten_to_rgb(img: &DynamicImage, bg: [u8; 3]) -> RgbImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut rgb = RgbImage::new(w, h);

    for (x, y, px) in rgba.enumerate_pixels() {
        let a = px[3] as f32 / 255.0;
        let inv_a = 1.0 - a;
        let r = (px[0] as f32 * a + bg[0] as f32 * inv_a).round() as u8;
        let g = (px[1] as f32 * a + bg[1] as f32 * inv_a).round() as u8;
        let b = (px[2] as f32 * a + bg[2] as f32 * inv_a).round() as u8;
        rgb.put_pixel(x, y, Rgb([r, g, b]));
    }

    rgb
}

fn parse_hex_rgb(hex: &str) -> Option<[u8; 3]> {
    let s = hex.trim().trim_start_matches('#');
    if s.len() != 6 {
        return None;
    }
    let r = u8::from_str_radix(&s[0..2], 16).ok()?;
    let g = u8::from_str_radix(&s[2..4], 16).ok()?;
    let b = u8::from_str_radix(&s[4..6], 16).ok()?;
    Some([r, g, b])
}
