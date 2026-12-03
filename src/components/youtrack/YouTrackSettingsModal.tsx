import React, { useState, useEffect } from 'react';
import { RotateCcw, Check } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { YouTrackSettings } from '../../types';

interface YouTrackSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: YouTrackSettings;
  onSave: (next: YouTrackSettings) => void;
  onReset: () => void;
}

export const YouTrackSettingsModal: React.FC<YouTrackSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
  onReset,
}) => {
  const [youtrackUrl, setYoutrackUrl] = useState(settings.youtrackUrl);
  const [defaultModule, setDefaultModule] = useState(settings.defaultModule);

  useEffect(() => {
    if (isOpen) {
      setYoutrackUrl(settings.youtrackUrl);
      setDefaultModule(settings.defaultModule);
    }
  }, [isOpen, settings]);

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    onSave({ youtrackUrl, defaultModule });
    onClose();
  };

  const handleReset = () => {
    onReset();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Настройки YouTrack и GreenData"
      maxWidth="md"
      onSubmit={handleSave}
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleReset}
            leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
          >
            Сбросить
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Отмена
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              leftIcon={<Check className="w-3.5 h-3.5" />}
            >
              Сохранить
            </Button>
          </div>
        </div>
      }
    >
      <form onSubmit={handleSave} className="space-y-3.5 text-xs">
        <Input
          label="URL фильтра задач YouTrack"
          value={youtrackUrl}
          onChange={(e) => setYoutrackUrl(e.target.value)}
          placeholder="https://youtrack.greendatasoft.ru/issues?q=..."
          helperText="Ссылка на сохранённый поиск или список задач в YouTrack"
        />

        <Input
          label="Модуль GreenData по умолчанию"
          value={defaultModule}
          onChange={(e) => setDefaultModule(e.target.value)}
          placeholder="Финансовый конвейер"
          helperText="Подставляется в поле «Модуль» при переносе задачи в форму GreenData"
        />
      </form>
    </Modal>
  );
};
