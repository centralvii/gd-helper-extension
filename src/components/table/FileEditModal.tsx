import React, { useState, useEffect, useMemo } from 'react';
import { Check, Calendar, Clock, FileCode, ArrowRight } from 'lucide-react';
import { Modal, Button, Input, Textarea } from '../ui';
import { FileRow, VariableDefinition } from '../../types';
import { applyTemplate } from '../../core/templateEngine';

interface FileEditModalProps {
  file: FileRow | null;
  variables: VariableDefinition[];
  template?: string;
  globalVariables?: Record<string, string>;
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string, cleanName: string, description: string, variables: Record<string, string>) => void;
}

export const FileEditModal: React.FC<FileEditModalProps> = ({
  file,
  variables,
  template,
  globalVariables,
  isOpen,
  onClose,
  onSave,
}) => {
  const [cleanName, setCleanName] = useState('');
  const [description, setDescription] = useState('');
  const [customVars, setCustomVars] = useState<Record<string, string>>({});

  useEffect(() => {
    if (file) {
      setCleanName(file.cleanName);
      setDescription(file.description || '');
      setCustomVars(file.variables || {});
    }
  }, [file]);

  const outputPreview = useMemo(() => {
    if (!file) return '';
    if (!template) return file.newName || file.originalName;
    return applyTemplate(
      template,
      { ...file, cleanName, variables: customVars },
      globalVariables || {}
    );
  }, [file, template, cleanName, customVars, globalVariables]);

  if (!file) return null;

  const handleSave = () => {
    onSave(file.id, cleanName, description, customVars);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Редактирование файла #${file.order}`}
      maxWidth="md"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Отмена
          </Button>
          <Button
            variant="emerald"
            size="sm"
            leftIcon={<Check className="w-3.5 h-3.5" />}
            onClick={handleSave}
          >
            Сохранить
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Original File Info */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-[11px] shadow-2xs">
          <div className="flex items-center gap-1.5 text-slate-600 min-w-0">
            <FileCode className="w-3.5 h-3.5 text-accent-600 flex-shrink-0" />
            <span className="font-semibold text-slate-800 flex-shrink-0">Исходный файл:</span>
            <span className="font-mono text-slate-900 font-bold truncate" title={file.originalName}>{file.originalName}</span>
          </div>
          {outputPreview && (
            <div className="flex items-center gap-1.5 text-slate-600 min-w-0">
              <ArrowRight className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
              <span className="font-semibold text-slate-800 flex-shrink-0">На выходе:</span>
              <span className="font-mono text-emerald-700 font-semibold truncate" title={outputPreview}>{outputPreview}</span>
            </div>
          )}
          <div className="flex items-center gap-4 text-slate-500">
            {file.detectedDate && (
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" />
                {file.detectedDate}
              </span>
            )}
            {file.detectedTime && (
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                {file.detectedTime}
              </span>
            )}
            <span className="font-mono font-semibold">Порядок: #{file.order}</span>
          </div>
        </div>

        {/* Clean Name Input */}
        <Input
          label="Очищенное имя (без расширения)"
          value={cleanName}
          onChange={(e) => setCleanName(e.target.value)}
          placeholder="Например: Новая форма заявки"
        />

        {/* Custom Variables */}
        {variables.length > 0 && (
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              Теги этого файла:
            </label>
            <div className="grid grid-cols-1 gap-2">
              {variables.map((v) => (
                <div key={v.key} className="flex items-center gap-2">
                  <span className="w-24 text-[11px] font-mono font-bold text-accent-700 truncate">{`{${v.key}}`}</span>
                  <input
                    type="text"
                    value={customVars[v.key] || ''}
                    placeholder="Значение для этого файла"
                    onChange={(e) =>
                      setCustomVars((prev) => ({ ...prev, [v.key]: e.target.value }))
                    }
                    className="flex-1 bg-slate-50/70 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/10 shadow-2xs transition-all"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Description for README */}
        <Textarea
          label="Описание для README.txt"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Кратко: зачем нужен файл…"
        />
      </div>
    </Modal>
  );
};
