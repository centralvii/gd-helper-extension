import React, { useEffect, useState } from 'react';
import { useImplementationTasks } from '../../hooks/useImplementationTasks';
import { TaskSelector } from './TaskSelector';
import { TaskEditor } from './TaskEditor';
import { TaskImportExportModal } from './TaskImportExportModal';
import { BuildPackage } from '../../types';

interface ImplementationToolProps {
  packages?: BuildPackage[];
  tasksState: ReturnType<typeof useImplementationTasks>;
  onNavigateToPackage?: (pkgId: string) => void;
  onSetStartNumber?: (num: number) => void;
  onShowToast?: (notification: { fileName: string; number: number }) => void;
}

export const ImplementationTool: React.FC<ImplementationToolProps> = ({
  packages = [],
  tasksState,
  onNavigateToPackage,
  onSetStartNumber,
  onShowToast,
}) => {
  const {
    tasks,
    activeTask,
    createTask,
    updateTask,
    deleteTask,
    duplicateTask,
    selectTask,
    addSection,
    updateSection,
    deleteSection,
    reorderSections,
    addChangeItem,
    updateChangeItem,
    deleteChangeItem,
    restoreChangeItem,
    toggleChangeItemCollected,
    setAllChangeItemsCollected,
    reorderChangeItems,
    moveChangeItem,
    importTasks,
  } = tasksState;

  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  // Навигация iOS: список задач ↔ открытая задача
  const [view, setView] = useState<'detail' | 'list'>('detail');

  // Смена активной задачи (выбор, создание, перенос из YouTrack) открывает её экран
  const activeTaskId = activeTask?.id;
  useEffect(() => {
    setView('detail');
  }, [activeTaskId]);
  const [importExportDefaultTab, setImportExportDefaultTab] = useState<'export' | 'import'>('export');

  const handleOpenImportExport = (tab: 'export' | 'import' = 'export') => {
    setImportExportDefaultTab(tab);
    setIsImportExportOpen(true);
  };

  return (
    <div className="space-y-3">
      {/* Top Task Selector bar */}
      <TaskSelector
        tasks={tasks}
        activeTask={activeTask}
        onSelectTask={selectTask}
        onCreateTask={() => createTask()}
        onDuplicateTask={duplicateTask}
        onDeleteTask={deleteTask}
        onUpdateTask={updateTask}
        onOpenImportExport={handleOpenImportExport}
        view={view}
        onChangeView={setView}
      />

      {/* Main Task Editor */}
      {activeTask && view === 'detail' && (
        <div className="space-y-3 animate-screen-in">
        <TaskEditor
          task={activeTask}
          packages={packages}
          onNavigateToPackage={onNavigateToPackage}
          onUpdateTask={updateTask}
          onAddSection={addSection}
          onUpdateSection={updateSection}
          onDeleteSection={deleteSection}
          onReorderSections={reorderSections}
          onAddChangeItem={addChangeItem}
          onUpdateChangeItem={updateChangeItem}
          onDeleteChangeItem={deleteChangeItem}
          onRestoreChangeItem={restoreChangeItem}
          onToggleChangeItemCollected={toggleChangeItemCollected}
          onSetAllChangeItemsCollected={setAllChangeItemsCollected}
          onReorderChangeItems={reorderChangeItems}
          onMoveChangeItem={moveChangeItem}
          onOpenImportExport={handleOpenImportExport}
          onSetStartNumber={onSetStartNumber}
          onShowToast={onShowToast}
        />
        </div>
      )}

      {/* Backup / Export / Import Modal */}
      <TaskImportExportModal
        isOpen={isImportExportOpen}
        onClose={() => setIsImportExportOpen(false)}
        tasks={tasks}
        activeTask={activeTask}
        onImport={importTasks}
        defaultTab={importExportDefaultTab}
      />
    </div>
  );
};
