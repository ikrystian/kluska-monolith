'use client';

import { PlusCircle, Trash2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';

export interface SurveyQuestionDraft {
    id: string;
    type: 'open' | 'closed';
    text: string;
    options: string[];
    required: boolean;
}

export function createEmptyQuestion(): SurveyQuestionDraft {
    return { id: uuidv4(), type: 'open', text: '', options: [], required: true };
}

/** Zwraca komunikat błędu albo null. */
export function validateSurveyQuestions(questions: SurveyQuestionDraft[]): string | null {
    if (questions.length === 0) return 'Ankieta musi mieć co najmniej jedno pytanie';
    if (questions.some(q => !q.text.trim())) return 'Wszystkie pytania muszą mieć treść';
    if (questions.some(q => q.type === 'closed' && q.options.filter(o => o.trim()).length < 2)) {
        return 'Pytania zamknięte muszą mieć co najmniej 2 opcje';
    }
    return null;
}

/** Konwertuje szkic na format zapisywany w bazie (puste opcje odrzucone, opcje tylko dla zamkniętych). */
export function toSurveyQuestionPayload(questions: SurveyQuestionDraft[]) {
    return questions.map(q => ({
        id: q.id,
        type: q.type,
        text: q.text,
        options: q.type === 'closed' ? q.options.filter(o => o.trim()) : [],
        required: q.required,
    }));
}

interface SurveyQuestionsEditorProps {
    questions: SurveyQuestionDraft[];
    onChange: (questions: SurveyQuestionDraft[]) => void;
}

export function SurveyQuestionsEditor({ questions, onChange }: SurveyQuestionsEditorProps) {
    const addQuestion = () => onChange([...questions, createEmptyQuestion()]);

    const removeQuestion = (id: string) => {
        if (questions.length > 1) onChange(questions.filter(q => q.id !== id));
    };

    const updateQuestion = (id: string, updates: Partial<SurveyQuestionDraft>) => {
        onChange(questions.map(q => (q.id === id ? { ...q, ...updates } : q)));
    };

    const addOption = (questionId: string) => {
        onChange(questions.map(q =>
            q.id === questionId ? { ...q, options: [...q.options, ''] } : q
        ));
    };

    const updateOption = (questionId: string, optionIndex: number, value: string) => {
        onChange(questions.map(q =>
            q.id === questionId
                ? { ...q, options: q.options.map((opt, idx) => (idx === optionIndex ? value : opt)) }
                : q
        ));
    };

    const removeOption = (questionId: string, optionIndex: number) => {
        onChange(questions.map(q =>
            q.id === questionId
                ? { ...q, options: q.options.filter((_, idx) => idx !== optionIndex) }
                : q
        ));
    };

    return (
        <div className="space-y-4">
            {questions.map((question, qIndex) => (
                <div key={question.id} className="p-4 rounded-lg border space-y-4">
                    <div className="flex items-start gap-4">
                        <div className="flex-1 space-y-4">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-muted-foreground">
                                    Pytanie {qIndex + 1}
                                </span>
                                <Select
                                    value={question.type}
                                    onValueChange={(v: 'open' | 'closed') => updateQuestion(question.id, {
                                        type: v,
                                        options: v === 'closed' && question.options.length === 0 ? ['', ''] : question.options,
                                    })}
                                >
                                    <SelectTrigger className="w-40">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="open">Otwarte</SelectItem>
                                        <SelectItem value="closed">Zamknięte</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <Input
                                value={question.text}
                                onChange={e => updateQuestion(question.id, { text: e.target.value })}
                                placeholder="Treść pytania..."
                            />

                            {question.type === 'closed' && (
                                <div className="pl-4 space-y-2">
                                    <Label className="text-sm text-muted-foreground">Opcje odpowiedzi:</Label>
                                    {question.options.map((option, oIndex) => (
                                        <div key={oIndex} className="flex items-center gap-2">
                                            <Input
                                                value={option}
                                                onChange={e => updateOption(question.id, oIndex, e.target.value)}
                                                placeholder={`Opcja ${oIndex + 1}`}
                                                className="flex-1"
                                            />
                                            {question.options.length > 2 && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => removeOption(question.id, oIndex)}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            )}
                                        </div>
                                    ))}
                                    <Button variant="outline" size="sm" onClick={() => addOption(question.id)}>
                                        <PlusCircle className="mr-2 h-4 w-4" />
                                        Dodaj opcję
                                    </Button>
                                </div>
                            )}

                            <div className="flex items-center space-x-2">
                                <Checkbox
                                    id={`required-${question.id}`}
                                    checked={question.required}
                                    onCheckedChange={checked => updateQuestion(question.id, { required: !!checked })}
                                />
                                <Label htmlFor={`required-${question.id}`} className="text-sm">
                                    Wymagane
                                </Label>
                            </div>
                        </div>

                        {questions.length > 1 && (
                            <Button variant="ghost" size="icon" onClick={() => removeQuestion(question.id)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                        )}
                    </div>
                </div>
            ))}

            <Button variant="outline" onClick={addQuestion} className="w-full">
                <PlusCircle className="mr-2 h-4 w-4" />
                Dodaj pytanie
            </Button>
        </div>
    );
}
