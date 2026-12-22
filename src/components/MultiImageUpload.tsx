import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, Upload, X } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { UI } from '../theme/tokens';
import { resizeImageFile } from '../utils/format';

interface MultiImageUploadProps {
  values: string[];
  onChange: (nextValues: string[]) => void;
  label?: string;
  helperText?: string;
  maxImages?: number;
  disabled?: boolean;
}

export const MultiImageUpload: React.FC<MultiImageUploadProps> = ({
  values,
  onChange,
  label,
  helperText,
  maxImages = 10,
  disabled = false,
}) => {
  const { language } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const isHi = language === 'hi';
  const remainingSlots = Math.max(0, maxImages - values.length);

  const processFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || disabled) return;
    setUploadError('');

    const allFiles = Array.from(fileList);
    const imageFiles = allFiles.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setUploadError(
        isHi
          ? 'कृपया केवल मान्य इमेज फ़ाइलें (JPG, PNG, WEBP) चुनें।'
          : 'Please select valid image files only (JPG, PNG, WEBP).'
      );
      return;
    }

    if (remainingSlots <= 0) {
      setUploadError(
        isHi
          ? `अधिकतम ${maxImages} तस्वीरें ही अपलोड की जा सकती हैं।`
          : `Maximum ${maxImages} images allowed.`
      );
      return;
    }

    const selected = imageFiles.slice(0, remainingSlots);
    setIsProcessing(true);
    try {
      const encoded = await Promise.all(selected.map((file) => resizeImageFile(file)));
      const deduped = [...values];
      for (const img of encoded) {
        if (img && !deduped.includes(img)) {
          deduped.push(img);
        }
      }
      onChange(deduped);
      if (imageFiles.length > remainingSlots) {
        setUploadError(
          isHi
            ? `सीमा के कारण केवल ${remainingSlots} अतिरिक्त तस्वीरें जोड़ी गईं।`
            : `Only ${remainingSlots} more image(s) added due to limit of ${maxImages}.`
        );
      }
    } catch {
      setUploadError(
        isHi
          ? 'कुछ तस्वीरें प्रोसेस नहीं हो सकीं। कृपया पुनः प्रयास करें।'
          : 'Failed to process one or more images. Please try again.'
      );
    } finally {
      setIsProcessing(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const handleRemove = (index: number) => {
    if (disabled) return;
    onChange(values.filter((_, i) => i !== index));
    setUploadError('');
  };

  return (
    <div className="space-y-2">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label className="font-bold text-[var(--mnp-text-secondary)] block">
            {label}
          </label>
          {values.length > 0 && (
            <span className="text-[10.5px] font-semibold text-[var(--mnp-primary)] tabular-nums">
              {values.length}/{maxImages}
            </span>
          )}
        </div>
      )}

      <div
        className={`rounded-[12px] border transition-colors p-2.5 space-y-2.5 ${
          isDragging
            ? 'border-[var(--mnp-primary)] bg-[var(--mnp-primary-soft)]'
            : 'border-[var(--mnp-border-strong)] bg-[var(--mnp-surface-muted)]/60'
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void processFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          disabled={disabled || isProcessing}
          onChange={(e) => void processFiles(e.target.files)}
          className="hidden"
        />

        <button
          type="button"
          disabled={disabled || isProcessing || remainingSlots <= 0}
          onClick={() => inputRef.current?.click()}
          className="w-full min-h-[76px] rounded-[10px] border-2 border-dashed border-[var(--mnp-border-strong)] hover:border-[var(--mnp-primary)] bg-[var(--mnp-surface)] hover:bg-[var(--mnp-primary-soft)]/40 px-3 py-2.5 flex flex-col items-center justify-center gap-1 text-center transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <span className="w-8 h-8 rounded-full bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] flex items-center justify-center">
            {isProcessing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : values.length > 0 ? (
              <ImagePlus className="w-4 h-4" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
          </span>
          <span className="text-xs font-bold text-[var(--mnp-text)]">
            {isProcessing
              ? isHi
                ? 'तस्वीरें अपलोड हो रही हैं...'
                : 'Processing images...'
              : values.length > 0
                ? isHi
                  ? 'और तस्वीरें जोड़ें (एकाधिक चुन सकते हैं)'
                  : 'Add more images (multiple supported)'
                : isHi
                  ? 'तस्वीरें अपलोड करने के लिए क्लिक करें या यहाँ छोड़ें'
                  : 'Click to upload images or drag & drop'}
          </span>
          <span className="text-[10.5px] text-[var(--mnp-text-muted)]">
            {helperText ||
              (isHi
                ? `JPG, PNG, WEBP · एक साथ कई तस्वीरें चुन सकते हैं (अधिकतम ${maxImages})`
                : `JPG, PNG, WEBP · Select one or multiple images (up to ${maxImages})`)}
          </span>
        </button>

        {uploadError && (
          <p className={UI.errorText} role="alert">
            {uploadError}
          </p>
        )}

        {/* Uploaded Images Preview Strip — shown at bottom of widget when images exist */}
        {values.length > 0 && (
          <div className="pt-1 border-t border-[var(--mnp-border)]">
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
              {values.map((imgSrc, idx) => (
                <div
                  key={`${idx}-${imgSrc.slice(0, 32)}`}
                  className="relative group aspect-square rounded-[10px] overflow-hidden border border-[var(--mnp-border)] bg-[var(--mnp-surface)] shadow-2xs"
                >
                  <img
                    src={imgSrc}
                    alt={`Upload ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9.5px] font-bold">
                    {idx === 0 ? (isHi ? 'मुख्य' : 'Cover') : `#${idx + 1}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    aria-label={isHi ? `तस्वीर ${idx + 1} हटाएं` : `Remove image ${idx + 1}`}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 hover:bg-red-600 text-white flex items-center justify-center shadow transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
