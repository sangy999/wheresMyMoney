import React, { useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { t } from '../utils/translations';
import Tooltip from './Tooltip';

export default function FileUpload({ compact = false }: { compact?: boolean }) {
  const { loadCSVs, isLoading, currentLanguage, sources } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputId = compact ? 'csvFileCompact' : 'csvFile';
  const [dragging, setDragging] = useState(false);
  const hasSources = sources.length > 0;
  const compactLabel = hasSources ? t('addCsv', currentLanguage) : t('chooseFile', currentLanguage);

  const handleFiles = async (fileList?: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    await loadCSVs(Array.from(fileList));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await handleFiles(e.target.files);
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    await handleFiles(e.dataTransfer.files);
  };

  return (
    <>
      <div
        className={`file-input-wrapper ${dragging ? 'dragging' : ''} ${compact ? 'compact' : 'dropzone'}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          id={inputId}
          accept=".csv"
          multiple
          onChange={handleFileSelect}
        />
        <Tooltip
          text={compact ? `${compactLabel}. ${t('csvHint', currentLanguage)}` : t('csvHint', currentLanguage)}
          placement={compact ? 'bottom' : 'top'}
        >
          <label
            htmlFor={inputId}
            className={`file-label ${compact ? 'compact' : ''} ${hasSources ? 'file-selected' : ''}`}
            aria-label={compact ? compactLabel : undefined}
          >
            {compact ? (
              <>
                <span className="file-name-full">{compactLabel}</span>
                <span className="file-name-short">CSV</span>
              </>
            ) : (dragging ? t('dropHint', currentLanguage) : t('chooseFile', currentLanguage))}
          </label>
        </Tooltip>
      </div>
      {isLoading && (
        <div id="loading" className="loading">
          {t('analyzing', currentLanguage)}
        </div>
      )}
    </>
  );
}
