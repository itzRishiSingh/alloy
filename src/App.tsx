import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import type { AppView, PresetDefinition } from './types';
import { ACCEPT_STRING, SUPPORTED_EXTENSIONS } from './formats';
import { pickFiles } from './lib/bridge';
import { useTheme } from './hooks/useTheme';
import { useHistory } from './hooks/useHistory';
import { useConversionQueue } from './hooks/useConversionQueue';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { ConvertView } from './components/ConvertView';
import { InspectorPanel } from './components/InspectorPanel';
import { MergePdfView } from './components/MergePdfView';
import { PresetsView } from './components/PresetsView';
import { HistoryView } from './components/HistoryView';
import { ToastContainer } from './components/ToastContainer';

export const App: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const history = useHistory();
  const queue = useConversionQueue({ onHistoryAdd: history.addEntry });

  const [activeView, setActiveView] = useState<AppView>('convert');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const browserFileInputRef = useRef<HTMLInputElement>(null);

  const handleBrowseFiles = useCallback(async () => {
    if (queue.isDesktop) {
      const paths = await pickFiles({
        multi: true,
        filters: [
          {
            name: 'Supported Media',
            extensions: SUPPORTED_EXTENSIONS,
          },
        ],
      });
      if (paths.length > 0) {
        await queue.addNativePaths(paths);
      }
      return;
    }
    browserFileInputRef.current?.click();
  }, [queue]);

  // Global keyboard shortcuts: Ctrl+1..4 views, Ctrl+O open, Ctrl+Enter convert
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;

      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (e.key === '1' && !inEditable) {
        e.preventDefault();
        setActiveView('convert');
      } else if (e.key === '2' && !inEditable) {
        e.preventDefault();
        setActiveView('merge');
      } else if (e.key === '3' && !inEditable) {
        e.preventDefault();
        setActiveView('presets');
      } else if (e.key === '4' && !inEditable) {
        e.preventDefault();
        setActiveView('history');
      } else if (e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleBrowseFiles();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (activeView === 'convert') {
          void queue.convertAll();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, handleBrowseFiles, queue]);

  // Native Tauri drag-and-drop support (Electron uses getPathForFile on drop)
  useEffect(() => {
    if (!queue.env.isTauri) return;
    let active = true;
    let unlisten: (() => void) | undefined;

    void import('@tauri-apps/api/webviewWindow')
      .then(({ getCurrentWebviewWindow }) =>
        getCurrentWebviewWindow().onDragDropEvent((event) => {
          if (!active) return;
          if (event.payload.type === 'drop' && event.payload.paths?.length) {
            void queue.addNativePaths(event.payload.paths);
          }
        })
      )
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {
        // Ignore when unavailable
      });

    return () => {
      active = false;
      unlisten?.();
    };
  }, [queue.env.isTauri, queue.addNativePaths]);

  const queuedImages = useMemo(
    () => queue.items.filter((i) => i.category === 'image'),
    [queue.items]
  );

  const handleApplyPreset = useCallback(
    (preset: PresetDefinition) => {
      queue.updateTuning(preset.tuning);
      queue.setAllTargetFormat(preset.targetFormat);
      setActiveView('convert');
      queue.pushToast(`PATCH LOADED`, 'success', `${preset.name} → ${preset.targetFormat.toUpperCase()}`);
    },
    [queue]
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-screen w-screen overflow-hidden flex flex-col hw-chassis text-[var(--ink)]">
        {/* Shared browser file input fallback */}
        <input
          ref={browserFileInputRef}
          type="file"
          multiple
          accept={ACCEPT_STRING}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files?.length) {
              queue.addBrowserFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <TitleBar
          activeView={activeView}
          queueCount={queue.stats.total}
          theme={theme}
          onToggleTheme={toggleTheme}
          env={queue.env}
          runtime={queue.runtime}
          checkingEnv={queue.checkingEnv}
          onRefreshEnv={queue.refreshEnvironment}
        />

        <div className="flex-1 min-h-0 flex overflow-hidden">
          <Sidebar
            activeView={activeView}
            onChangeView={setActiveView}
            queueCount={queue.stats.total}
            imageCount={queue.stats.imageCount}
            historyCount={history.entries.length}
            isConverting={queue.isConverting}
            outputMode={queue.outputMode}
            customOutputDir={queue.customOutputDir}
            onSelectSameFolder={() => queue.setOutputMode('same')}
            onSelectCustomFolder={() => void queue.chooseCustomOutputFolder()}
            env={queue.env}
            runtime={queue.runtime}
          />

          <main className="flex-1 min-w-0 min-h-0 flex overflow-hidden">
            {activeView === 'convert' && (
              <>
                <ConvertView
                  items={queue.items}
                  selectedId={queue.selectedId}
                  onSelectItem={queue.setSelectedId}
                  inspectorOpen={inspectorOpen}
                  onToggleInspector={() => setInspectorOpen((v) => !v)}
                  isDesktop={queue.isDesktop}
                  isConverting={queue.isConverting}
                  onBrowseFiles={() => void handleBrowseFiles()}
                  onDropFiles={queue.addBrowserFiles}
                  onChangeTarget={queue.setTargetFormat}
                  onChangeAllTarget={queue.setAllTargetFormat}
                  onConvertSingle={(id) => void queue.convertSingle(id)}
                  onConvertAll={() => void queue.convertAll()}
                  onCancelItem={(id) => void queue.cancelItem(id)}
                  onRevealItem={(item) => void queue.revealItem(item)}
                  onOpenItem={(item) => void queue.openItem(item)}
                  onRemoveItem={queue.removeItem}
                  onClearDone={queue.clearCompleted}
                  onApplyQuickPair={(target) => queue.setAllTargetFormat(target)}
                />

                <AnimatePresence initial={false}>
                  {inspectorOpen && (
                    <InspectorPanel
                      key="inspector-panel"
                      selectedItem={queue.selectedItem}
                      items={queue.items}
                      tuning={queue.tuning}
                      outputMode={queue.outputMode}
                      customOutputDir={queue.customOutputDir}
                      onChangeTarget={queue.setTargetFormat}
                      onChangeAllTarget={queue.setAllTargetFormat}
                      onUpdateTuning={queue.updateTuning}
                      onResetTuning={queue.resetTuning}
                      onChooseOutputFolder={() => void queue.chooseCustomOutputFolder()}
                    />
                  )}
                </AnimatePresence>
              </>
            )}

            {activeView === 'merge' && (
              <MergePdfView
                queuedImages={queuedImages}
                isDesktop={queue.isDesktop}
                onAddNativePaths={(paths) => void queue.addNativePaths(paths)}
                onAddBrowserFiles={queue.addBrowserFiles}
                onMerge={queue.mergePdf}
              />
            )}

            {activeView === 'presets' && (
              <PresetsView onApplyPreset={handleApplyPreset} />
            )}

            {activeView === 'history' && (
              <HistoryView
                entries={history.entries}
                isDesktop={queue.isDesktop}
                onClearHistory={history.clearHistory}
              />
            )}
          </main>
        </div>

        <ToastContainer toasts={queue.toasts} onDismiss={queue.dismissToast} />
      </div>
    </MotionConfig>
  );
};

export default App;
