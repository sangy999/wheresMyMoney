import React, { useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { t } from '../utils/translations';

export default function FileUpload({ compact = false }: { compact?: boolean }) {
  const { loadCSV, isLoading, currentLanguage, fileName } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputId = compact ? 'csvFileCompact' : 'csvFile';
  const [dragging, setDragging] = useState(false);

  const handleFile = async (file?: File) => {
    if (file) {
      await loadCSV(file);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await handleFile(e.target.files?.[0]);
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await handleFile(file);
    }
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
          onChange={handleFileSelect}
        />
        <label
          htmlFor={inputId}
          className={`file-label ${compact ? 'compact' : ''} ${fileName ? 'file-selected' : ''}`}
          aria-label={compact ? (fileName || t('replaceFile', currentLanguage)) : undefined}
        >
          {compact ? (
            <>
              <span className="file-name-full">{fileName || t('replaceFile', currentLanguage)}</span>
              <span className="file-name-short">CSV</span>
            </>
          ) : (dragging ? t('dropHint', currentLanguage) : t('chooseFile', currentLanguage))}
        </label>
      </div>
      {isLoading && (
        <div id="loading" className="loading">
          {t('analyzing', currentLanguage)}
        </div>
      )}
    </>
  );
}
