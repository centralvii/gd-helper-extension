import React, { useEffect, useState } from 'react';
import { Check, Copy, FileText } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Textarea';

interface LogReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  markdown: string;
}

export const LogReportModal: React.FC<LogReportModalProps> = ({
  isOpen,
  onClose,
  markdown,
}) => {
  const [content, setContent] = useState(markdown);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setContent(markdown);
      setCopied(false);
    }
  }, [isOpen, markdown]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const sizeKb = (new Blob([content]).size / 1024).toFixed(1);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Выжимка для AI / Jira"
      maxWidth="lg"
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          <span className="text-[11px] font-mono text-gd-muted">
            Размер: {sizeKb} КБ
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Закрыть
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleCopy()}
              leftIcon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            >
              {copied ? 'Скопировано' : 'Скопировать выжимку'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-2.5 text-xs">
        <div className="flex items-center gap-1.5 text-[11px] text-gd-muted">
          <FileText className="w-3.5 h-3.5 text-gd-accent" />
          <span>Проверьте или отредактируйте технический отчёт перед копированием:</span>
        </div>
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={14}
          className="font-mono text-[11.5px] leading-relaxed"
        />
      </div>
    </Modal>
  );
};
