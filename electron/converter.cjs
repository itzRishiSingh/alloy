'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { PDFDocument } = require('pdf-lib');
const {
  getExtension,
  stripExtension,
  ensureDir,
  cleanupDir,
  uniqueOutputPath,
  isImageExt,
  isAudioExt,
  isVideoExt,
  isPdfExt,
  findExecutable,
  parsePageRanges,
  resolutionToSize,
  resolutionToScaleFilter,
  qualityToJpegQ,
  hexToFfmpegColor,
} = require('./utils.cjs');

/** Map<string, { proc: ChildProcess, cancelled: boolean }> */
const activeJobs = new Map();

let cachedEnv = null;

function detectBinaries(forceRefresh = false) {
  if (cachedEnv && !forceRefresh) return cachedEnv;

  const extraDirs = [
    'C:\\ffmpeg\\bin',
    'C:\\Program Files\\ffmpeg\\bin',
    'C:\\Program Files\\MiKTeX\\miktex\\bin\\x64',
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'MiKTeX', 'miktex', 'bin', 'x64'),
  ];

  const ffmpegPath = findExecutable('ffmpeg', extraDirs);
  const ffprobePath = findExecutable('ffprobe', extraDirs) ||
    (ffmpegPath
      ? (() => {
          const sibling = path.join(path.dirname(ffmpegPath), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
          return fs.existsSync(sibling) ? sibling : null;
        })()
      : null);
  const pdfEnginePath = findExecutable('pdftoppm', extraDirs);

  let ffmpegVersion = null;
  if (ffmpegPath) {
    try {
      const out = execFileSync(ffmpegPath, ['-version'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
        timeout: 5000,
      });
      const firstLine = (out.split(/\r?\n/)[0] || '').trim();
      const match = firstLine.match(/ffmpeg version\s+([^\s]+)/i);
      ffmpegVersion = match ? match[1] : firstLine.slice(0, 48) || 'detected';
    } catch {
      ffmpegVersion = 'detected';
    }
  }

  cachedEnv = {
    isTauri: false,
    isElectron: true,
    ffmpegFound: Boolean(ffmpegPath),
    ffmpegPath,
    ffmpegVersion,
    ffprobePath,
    pdfEngineFound: Boolean(pdfEnginePath),
    pdfEnginePath,
  };
  return cachedEnv;
}

function checkEnvironment(forceRefresh = false) {
  const env = detectBinaries(forceRefresh);
  return {
    isTauri: false,
    isElectron: true,
    ffmpegFound: env.ffmpegFound,
    ffmpegPath: env.ffmpegPath,
    ffmpegVersion: env.ffmpegVersion,
    pdfEngineFound: env.pdfEngineFound,
    pdfEnginePath: env.pdfEnginePath,
  };
}

function killProcessTree(proc) {
  if (!proc || proc.killed) return;
  try {
    if (process.platform === 'win32' && proc.pid) {
      spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      });
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    try {
      proc.kill();
    } catch {
      // Ignore already exited process.
    }
  }
}

function cancelConversion(id) {
  const entry = activeJobs.get(id);
  if (!entry) return;
  entry.cancelled = true;
  killProcessTree(entry.proc);
}

function probeDurationSeconds(ffprobePath, inputPath) {
  if (!ffprobePath) return null;
  try {
    const out = execFileSync(
      ffprobePath,
      [
        '-v', 'error',
        '-show_entries', 'format=duration',
        '-of', 'default=noprint_wrappers=1:nokey=1',
        inputPath,
      ],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
        timeout: 8000,
      }
    );
    const val = parseFloat(out.trim());
    return Number.isFinite(val) && val > 0 ? val : null;
  } catch {
    return null;
  }
}

function runFfmpegJob({ id, ffmpegPath, args, durationSeconds, onProgress, stageLabel }) {
  return new Promise((resolve, reject) => {
    const fullArgs = ['-progress', 'pipe:1', '-nostats', ...args];
    const proc = spawn(ffmpegPath, fullArgs, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const job = { proc, cancelled: false };
    activeJobs.set(id, job);

    let stderrTail = '';
    let stdoutBuf = '';
    let lastEmitAt = 0;
    const startTime = Date.now();

    const emit = (progress, stage, etaSeconds) => {
      if (typeof onProgress !== 'function') return;
      onProgress({
        id,
        progress: Math.max(0, Math.min(100, Math.round(progress))),
        stage,
        ...(Number.isFinite(etaSeconds) && etaSeconds >= 0 ? { etaSeconds: Math.round(etaSeconds) } : {}),
      });
    };

    emit(2, stageLabel || 'Starting FFmpeg...');

    proc.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString('utf8');
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() || '';

      let outTimeUs = null;
      let progressFlag = null;

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        const eq = line.indexOf('=');
        if (eq === -1) continue;
        const key = line.slice(0, eq);
        const val = line.slice(eq + 1);
        if (key === 'out_time_us' || key === 'out_time_ms') {
          const parsed = parseInt(val, 10);
          if (Number.isFinite(parsed) && parsed >= 0) {
            outTimeUs = parsed;
          }
        } else if (key === 'progress') {
          progressFlag = val;
        }
      }

      const now = Date.now();
      if (progressFlag === 'end') {
        emit(98, 'Finalizing output...', 0);
        return;
      }

      if (outTimeUs !== null && durationSeconds && durationSeconds > 0 && now - lastEmitAt > 120) {
        lastEmitAt = now;
        const currentSec = outTimeUs / 1_000_000;
        const ratio = Math.min(0.97, currentSec / durationSeconds);
        const pct = Math.max(3, ratio * 100);
        const elapsedSec = (now - startTime) / 1000;
        const eta = ratio > 0.03 ? (elapsedSec * (1 - ratio)) / ratio : undefined;
        emit(pct, stageLabel || 'Converting...', eta);
      }
    });

    proc.stderr.on('data', (chunk) => {
      stderrTail += chunk.toString('utf8');
      if (stderrTail.length > 4000) {
        stderrTail = stderrTail.slice(-4000);
      }
    });

    proc.on('error', (err) => {
      activeJobs.delete(id);
      reject(err);
    });

    proc.on('close', (code) => {
      activeJobs.delete(id);
      if (job.cancelled) {
        const cancelErr = new Error('Conversion cancelled');
        cancelErr.code = 'CANCELLED';
        reject(cancelErr);
        return;
      }
      if (code === 0) {
        resolve();
      } else {
        const lines = stderrTail
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const detail = lines.slice(-3).join(' | ') || `FFmpeg exited with code ${code}`;
        reject(new Error(detail));
      }
    });
  });
}

function runProcessJob({ id, executable, args }) {
  return new Promise((resolve, reject) => {
    const proc = spawn(executable, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const job = { proc, cancelled: false };
    activeJobs.set(id, job);

    let stderrTail = '';
    proc.stderr.on('data', (chunk) => {
      stderrTail += chunk.toString('utf8');
      if (stderrTail.length > 3000) stderrTail = stderrTail.slice(-3000);
    });
    proc.on('error', (err) => {
      activeJobs.delete(id);
      reject(err);
    });
    proc.on('close', (code) => {
      activeJobs.delete(id);
      if (job.cancelled) {
        const cancelErr = new Error('Conversion cancelled');
        cancelErr.code = 'CANCELLED';
        reject(cancelErr);
        return;
      }
      if (code === 0) {
        resolve();
      } else {
        const detail = stderrTail.trim().split(/\r?\n/).slice(-2).join(' | ');
        reject(new Error(detail || `${path.basename(executable)} exited with code ${code}`));
      }
    });
  });
}

function buildImageArgs(inputPath, outputPath, targetExt, options) {
  const quality = Math.max(10, Math.min(100, Number(options.imageQuality) || 90));
  const maxWidth = Number(options.maxWidth) || 0;
  const sourceExt = getExtension(inputPath);
  const filters = [];

  if (targetExt === 'ico') {
    const cap = maxWidth > 0 ? Math.min(256, maxWidth) : 256;
    filters.push(`scale='min(${cap},iw)':'min(${cap},ih)':force_original_aspect_ratio=decrease`);
  } else if (maxWidth > 0) {
    filters.push(`scale='min(${maxWidth},iw)':-1`);
  }

  const args = ['-y', '-i', inputPath];

  if (filters.length > 0) {
    args.push('-vf', filters.join(','));
  }

  if (targetExt === 'jpg' || targetExt === 'jpeg') {
    args.push('-q:v', String(qualityToJpegQ(quality)));
    args.push('-frames:v', '1');
  } else if (targetExt === 'webp') {
    args.push('-q:v', String(quality));
    if (sourceExt !== 'gif') args.push('-frames:v', '1');
  } else if (targetExt === 'png') {
    const compression = Math.round(((100 - quality) / 90) * 9);
    args.push('-compression_level', String(Math.max(0, Math.min(9, compression))));
    args.push('-frames:v', '1');
  } else if (targetExt === 'bmp' || targetExt === 'tiff' || targetExt === 'ico') {
    args.push('-frames:v', '1');
  } else if (targetExt === 'gif' && sourceExt !== 'gif') {
    args.push('-frames:v', '1');
  }

  args.push(outputPath);
  return args;
}

function buildAudioVideoArgs(inputPath, outputPath, sourceExt, targetExt, options) {
  const audioBitrate = options.audioBitrate || '192k';
  const videoCrf = Math.max(15, Math.min(35, Number(options.videoCrf) || 23));
  const videoResolution = options.videoResolution || 'original';
  const scaleFilter = resolutionToScaleFilter(videoResolution);

  // Special workflow: Audio -> MP4 (Black screen or Cover Art)
  if (isAudioExt(sourceExt) && targetExt === 'mp4') {
    const mode = options.mp3ToMp4Mode || 'black';
    const coverPath = options.coverArtPath;
    if (mode === 'cover' && coverPath && fs.existsSync(coverPath)) {
      return [
        '-y',
        '-loop', '1',
        '-i', coverPath,
        '-i', inputPath,
        '-c:v', 'libx264',
        '-tune', 'stillimage',
        '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:a', 'aac',
        '-b:a', audioBitrate,
        '-pix_fmt', 'yuv420p',
        '-shortest',
        '-movflags', '+faststart',
        outputPath,
      ];
    }

    const size = resolutionToSize(videoResolution, '1280x720');
    const color = hexToFfmpegColor(options.backgroundColor || '#000000');
    return [
      '-y',
      '-f', 'lavfi',
      '-i', `color=c=${color}:s=${size}:r=25`,
      '-i', inputPath,
      '-c:v', 'libx264',
      '-tune', 'stillimage',
      '-c:a', 'aac',
      '-b:a', audioBitrate,
      '-pix_fmt', 'yuv420p',
      '-shortest',
      '-movflags', '+faststart',
      outputPath,
    ];
  }

  // Video/Audio -> Audio-only formats
  if (isAudioExt(targetExt)) {
    const args = ['-y', '-i', inputPath, '-vn'];
    if (targetExt === 'mp3') {
      args.push('-c:a', 'libmp3lame', '-b:a', audioBitrate);
    } else if (targetExt === 'wav') {
      args.push('-c:a', 'pcm_s16le');
    } else if (targetExt === 'flac') {
      args.push('-c:a', 'flac');
    } else if (targetExt === 'm4a' || targetExt === 'aac') {
      args.push('-c:a', 'aac', '-b:a', audioBitrate);
    } else if (targetExt === 'ogg') {
      args.push('-c:a', 'libvorbis', '-b:a', audioBitrate);
    } else if (targetExt === 'opus') {
      args.push('-c:a', 'libopus', '-b:a', audioBitrate);
    }
    args.push(outputPath);
    return args;
  }

  // Video -> GIF
  if (targetExt === 'gif') {
    const vfParts = ['fps=12'];
    if (scaleFilter) {
      vfParts.push(scaleFilter);
    } else {
      vfParts.push("scale='min(720,iw)':-1:flags=lanczos");
    }
    return ['-y', '-i', inputPath, '-vf', vfParts.join(','), outputPath];
  }

  // Video -> Video (MP4, MKV, MOV, WebM, AVI, etc.)
  const args = ['-y', '-i', inputPath];
  if (scaleFilter) {
    args.push('-vf', scaleFilter);
  }

  if (targetExt === 'webm') {
    args.push(
      '-c:v', 'libvpx-vp9',
      '-crf', String(Math.min(45, videoCrf + 6)),
      '-b:v', '0',
      '-c:a', 'libopus',
      '-b:a', audioBitrate
    );
  } else if (targetExt === 'mp4' || targetExt === 'mov' || targetExt === 'mkv') {
    args.push(
      '-c:v', 'libx264',
      '-crf', String(videoCrf),
      '-preset', 'medium',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', audioBitrate
    );
    if (targetExt === 'mp4' || targetExt === 'mov') {
      args.push('-movflags', '+faststart');
    }
  } else {
    args.push('-c:a', 'aac', '-b:a', audioBitrate);
  }

  args.push(outputPath);
  return args;
}

async function convertPdfToImages({ id, inputPath, outputDir, targetExt, options, env, onProgress }) {
  if (!env.pdfEnginePath) {
    throw new Error('pdftoppm.exe was not found. Install Poppler or MiKTeX to convert PDF pages to images.');
  }

  const dpi = Math.max(72, Math.min(600, Number(options.pdfDpi) || 200));
  const ranges = parsePageRanges(options.pdfPageRange);
  const baseName = stripExtension(path.basename(inputPath));
  const directFormat = targetExt === 'png' ? 'png' : 'jpg';
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alloy-pdf-'));

  const emit = (progress, stage) => {
    if (typeof onProgress === 'function') {
      onProgress({ id, progress: Math.round(progress), stage });
    }
  };

  try {
    emit(10, 'Rendering PDF pages...');
    const rawFiles = [];

    if (!ranges) {
      const prefix = path.join(tempDir, 'page');
      const args = [
        directFormat === 'png' ? '-png' : '-jpeg',
        '-r', String(dpi),
        inputPath,
        prefix,
      ];
      await runProcessJob({ id, executable: env.pdfEnginePath, args });
      const created = fs.readdirSync(tempDir)
        .filter((f) => f.startsWith('page-') && (f.endsWith('.png') || f.endsWith('.jpg')))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      for (const file of created) rawFiles.push(path.join(tempDir, file));
    } else {
      for (let i = 0; i < ranges.length; i += 1) {
        const { from, to } = ranges[i];
        const prefix = path.join(tempDir, `r${i}-page`);
        const args = [
          directFormat === 'png' ? '-png' : '-jpeg',
          '-r', String(dpi),
          '-f', String(from),
          '-l', String(to),
          inputPath,
          prefix,
        ];
        emit(10 + (i / ranges.length) * 65, `Rendering pages ${from}–${to}...`);
        await runProcessJob({ id, executable: env.pdfEnginePath, args });
        const created = fs.readdirSync(tempDir)
          .filter((f) => f.startsWith(`r${i}-page-`) && (f.endsWith('.png') || f.endsWith('.jpg')))
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        for (const file of created) rawFiles.push(path.join(tempDir, file));
      }
    }

    if (rawFiles.length === 0) {
      throw new Error('No PDF pages matched the requested range.');
    }

    emit(80, `Saving ${rawFiles.length} image${rawFiles.length === 1 ? '' : 's'}...`);
    const outputPaths = [];
    let totalSize = 0;
    const needsReencode = targetExt !== directFormat && !(targetExt === 'jpeg' && directFormat === 'jpg');

    for (let i = 0; i < rawFiles.length; i += 1) {
      const src = rawFiles[i];
      const pageLabel = rawFiles.length === 1 ? baseName : `${baseName}_page_${i + 1}`;
      const dest = uniqueOutputPath(outputDir, pageLabel, targetExt);

      if (needsReencode) {
        if (!env.ffmpegPath) {
          throw new Error(`FFmpeg is required to convert rendered PDF pages to .${targetExt}.`);
        }
        const imgArgs = buildImageArgs(src, dest, targetExt, options);
        await runFfmpegJob({
          id: `${id}-p${i}`,
          ffmpegPath: env.ffmpegPath,
          args: imgArgs,
          durationSeconds: null,
          onProgress: null,
          stageLabel: `Encoding page ${i + 1}...`,
        });
      } else {
        fs.copyFileSync(src, dest);
      }

      outputPaths.push(dest);
      totalSize += fs.statSync(dest).size;
      emit(80 + ((i + 1) / rawFiles.length) * 19, `Saved page ${i + 1} of ${rawFiles.length}`);
    }

    return {
      outputPath: outputPaths[0],
      outputPaths,
      outputSize: totalSize,
      outputName: path.basename(outputPaths[0]),
      message: `Rendered ${outputPaths.length} page${outputPaths.length === 1 ? '' : 's'} at ${dpi} DPI`,
    };
  } finally {
    cleanupDir(tempDir);
  }
}

async function mergeImagesToPdf(args, onProgress) {
  const startedAt = Date.now();
  const id = args.id || `merge-pdf-${Date.now()}`;
  const imagePaths = Array.isArray(args.imagePaths) ? args.imagePaths.filter((p) => p && fs.existsSync(p)) : [];

  if (imagePaths.length === 0) {
    return {
      id,
      success: false,
      outputPaths: [],
      error: 'No valid image files were provided to merge into PDF.',
    };
  }

  const env = detectBinaries();
  const firstDir = path.dirname(imagePaths[0]);
  const outputDir = args.outputDir || firstDir;
  ensureDir(outputDir);

  const rawBaseName = args.outputName
    ? stripExtension(args.outputName)
    : imagePaths.length === 1
      ? stripExtension(path.basename(imagePaths[0]))
      : `${stripExtension(path.basename(imagePaths[0]))}_merged`;
  const outputPath = uniqueOutputPath(outputDir, rawBaseName, 'pdf');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alloy-merge-'));

  const emit = (progress, stage) => {
    if (typeof onProgress === 'function') {
      onProgress({ id, progress: Math.round(progress), stage });
    }
  };

  try {
    emit(5, 'Creating PDF document...');
    const pdfDoc = await PDFDocument.create();

    for (let i = 0; i < imagePaths.length; i += 1) {
      const imgPath = imagePaths[i];
      const ext = getExtension(imgPath);
      emit(
        5 + (i / imagePaths.length) * 80,
        `Embedding image ${i + 1} of ${imagePaths.length}...`
      );

      let embedded;
      if (ext === 'png') {
        const bytes = fs.readFileSync(imgPath);
        embedded = await pdfDoc.embedPng(bytes);
      } else if (ext === 'jpg' || ext === 'jpeg') {
        const bytes = fs.readFileSync(imgPath);
        embedded = await pdfDoc.embedJpg(bytes);
      } else {
        if (!env.ffmpegPath) {
          throw new Error(`FFmpeg is required to convert .${ext} images for PDF merging.`);
        }
        const tempPng = path.join(tempDir, `img_${i}.png`);
        await runFfmpegJob({
          id: `${id}-img-${i}`,
          ffmpegPath: env.ffmpegPath,
          args: ['-y', '-i', imgPath, '-frames:v', '1', tempPng],
          durationSeconds: null,
          onProgress: null,
          stageLabel: `Preparing ${path.basename(imgPath)}...`,
        });
        const bytes = fs.readFileSync(tempPng);
        embedded = await pdfDoc.embedPng(bytes);
      }

      const { width, height } = embedded.scale(1);
      const page = pdfDoc.addPage([width, height]);
      page.drawImage(embedded, { x: 0, y: 0, width, height });
    }

    emit(92, 'Writing PDF file...');
    const pdfBytes = await pdfDoc.save();
    fs.writeFileSync(outputPath, pdfBytes);
    const stat = fs.statSync(outputPath);

    emit(100, 'PDF created');
    return {
      id,
      success: true,
      outputPath,
      outputPaths: [outputPath],
      outputSize: stat.size,
      durationMs: Date.now() - startedAt,
      outputName: path.basename(outputPath),
      message: `Merged ${imagePaths.length} image${imagePaths.length === 1 ? '' : 's'} into ${path.basename(outputPath)}`,
    };
  } catch (err) {
    return {
      id,
      success: false,
      outputPaths: [],
      durationMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    cleanupDir(tempDir);
  }
}

async function convertFile(request, onProgress) {
  const startedAt = Date.now();
  const id = request && request.id ? request.id : `job-${Date.now()}`;
  const inputPath = request && request.inputPath ? request.inputPath : '';
  const targetExt = String((request && request.targetFormat) || '').toLowerCase().replace(/^\./, '');
  const options = (request && request.options) || {};

  if (!inputPath || !fs.existsSync(inputPath)) {
    return {
      id,
      success: false,
      outputPaths: [],
      durationMs: Date.now() - startedAt,
      error: `Input file not found: ${inputPath}`,
    };
  }

  const sourceExt = getExtension(inputPath);
  const baseName = stripExtension(path.basename(inputPath));
  const outputDir = request.outputDir || path.dirname(inputPath);
  ensureDir(outputDir);

  const env = detectBinaries();
  let partialOutputPath = null;

  try {
    // 1. Single image -> PDF
    if (isImageExt(sourceExt) && targetExt === 'pdf') {
      const merged = await mergeImagesToPdf(
        {
          id,
          imagePaths: [inputPath],
          outputDir,
          quality: options.imageQuality || 90,
          outputName: baseName,
        },
        onProgress
      );
      return merged;
    }

    // 2. PDF -> Image(s)
    if (isPdfExt(sourceExt) && isImageExt(targetExt)) {
      const res = await convertPdfToImages({
        id,
        inputPath,
        outputDir,
        targetExt,
        options,
        env,
        onProgress,
      });
      if (typeof onProgress === 'function') {
        onProgress({ id, progress: 100, stage: 'Done' });
      }
      return {
        id,
        success: true,
        outputPath: res.outputPath,
        outputPaths: res.outputPaths,
        outputSize: res.outputSize,
        durationMs: Date.now() - startedAt,
        outputName: res.outputName,
        message: res.message,
      };
    }

    // 3. FFmpeg-powered image, audio, and video conversions
    if (!env.ffmpegPath) {
      throw new Error('FFmpeg (ffmpeg.exe) was not found. Install FFmpeg to convert media files offline.');
    }

    const outputPath = uniqueOutputPath(outputDir, baseName, targetExt);
    partialOutputPath = outputPath;

    if (isImageExt(sourceExt) && isImageExt(targetExt)) {
      const args = buildImageArgs(inputPath, outputPath, targetExt, options);
      await runFfmpegJob({
        id,
        ffmpegPath: env.ffmpegPath,
        args,
        durationSeconds: null,
        onProgress,
        stageLabel: `Converting image to ${targetExt.toUpperCase()}...`,
      });
    } else if (isAudioExt(sourceExt) || isVideoExt(sourceExt)) {
      const durationSeconds = probeDurationSeconds(env.ffprobePath, inputPath);
      const args = buildAudioVideoArgs(inputPath, outputPath, sourceExt, targetExt, options);
      const stageLabel =
        isAudioExt(sourceExt) && targetExt === 'mp4'
          ? options.mp3ToMp4Mode === 'cover' && options.coverArtPath
            ? 'Rendering MP4 with cover art...'
            : 'Rendering MP4 video...'
          : `Converting to ${targetExt.toUpperCase()}...`;

      await runFfmpegJob({
        id,
        ffmpegPath: env.ffmpegPath,
        args,
        durationSeconds,
        onProgress,
        stageLabel,
      });
    } else {
      throw new Error(`Unsupported conversion: .${sourceExt} → .${targetExt}`);
    }

    if (!fs.existsSync(outputPath)) {
      throw new Error('Conversion completed but no output file was created.');
    }

    const stat = fs.statSync(outputPath);
    if (typeof onProgress === 'function') {
      onProgress({ id, progress: 100, stage: 'Done', etaSeconds: 0 });
    }

    return {
      id,
      success: true,
      outputPath,
      outputPaths: [outputPath],
      outputSize: stat.size,
      durationMs: Date.now() - startedAt,
      outputName: path.basename(outputPath),
      message: `Saved ${path.basename(outputPath)}`,
    };
  } catch (err) {
    if (partialOutputPath && fs.existsSync(partialOutputPath)) {
      try {
        if (err && err.code === 'CANCELLED') {
          fs.unlinkSync(partialOutputPath);
        }
      } catch {
        // Ignore cleanup errors.
      }
    }
    const isCancelled = err && err.code === 'CANCELLED';
    return {
      id,
      success: false,
      outputPaths: [],
      durationMs: Date.now() - startedAt,
      error: isCancelled ? 'Conversion cancelled' : err instanceof Error ? err.message : String(err),
    };
  }
}

module.exports = {
  checkEnvironment,
  convertFile,
  mergeImagesToPdf,
  cancelConversion,
};
