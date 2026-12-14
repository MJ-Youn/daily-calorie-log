import React from 'react';
import { X } from 'lucide-react';
import { formatTime } from '../../lib/dateUtils';
import type { Log } from './types';

interface PhotoLightboxModalProps {
    log: Log;
    onClose: () => void;
}

export const PhotoLightboxModal: React.FC<PhotoLightboxModalProps> = ({ log, onClose }) => {
    if (!log.image_key) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={onClose}
        >
            <div
                className="relative w-full max-w-2xl flex flex-col items-center"
                onClick={(e) => e.stopPropagation()}
            >
                <img
                    src={`/api/images/view?key=${encodeURIComponent(log.image_key)}`}
                    alt={log.content}
                    className="max-h-[75vh] w-auto max-w-full object-contain bg-black"
                />
                <div className="mt-3 text-center text-white">
                    <p className="font-bold">{log.content}</p>
                    <p className="text-xs text-gray-300 mt-1">
                        {log.recorded_date} · {formatTime(log.created_at)} · {log.calories} Kcal · {log.protein}g 단백질
                    </p>
                </div>
                <button
                    onClick={onClose}
                    className="absolute -top-2 -right-2 p-2 bg-white text-gray-900 hover:bg-gray-200 transition-colors"
                    title="닫기"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>
        </div>
    );
};
