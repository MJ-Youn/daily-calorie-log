export interface Log {
    id: number;
    type: 'FOOD' | 'EXERCISE';
    content: string;
    calories: number;
    protein: number;
    created_at: string;
    recorded_date: string;
    category?: string;
    image_key?: string | null;
}

export interface FrequentItem {
    type: 'FOOD' | 'EXERCISE';
    content: string;
    calories: number;
    protein: number;
    category: string | null;
    use_count: number;
}

export interface StatData {
    recorded_date: string;
    total_intake: number;
    total_exercise: number;
    net_calories: number;
    total_protein: number;
}

export interface AnalyzedItem {
    type: 'FOOD' | 'EXERCISE';
    name: string;
    calories: number;
    protein: number;
    category?: string;
}

export interface AttachedPhoto {
    base64: string;
    mimeType: string;
    dataUrl: string;
}

export interface EditFormState {
    content: string;
    calories: string;
    protein: string;
    category: string;
}

export const CATEGORY_OPTIONS = [
    { value: 'BREAKFAST', label: '아침' },
    { value: 'LUNCH', label: '점심' },
    { value: 'DINNER', label: '저녁' },
    { value: 'SNACK', label: '간식' },
    { value: 'MORNING_EXERCISE', label: '아침 운동' },
    { value: 'EVENING_EXERCISE', label: '저녁 운동' },
    { value: 'OTHER', label: '기타' },
] as const;
