'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, PlusCircle, Trash2 } from 'lucide-react';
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
import { cn } from '@/lib/utils';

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
    /** Pytania, które mają już treść, są na starcie zwinięte do jednego wiersza. */
    collapsible?: boolean;
}

export function SurveyQuestionsEditor({ questions, onChange, collapsible = false }: SurveyQuestionsEditorProps) {
    const [collapsedIds, setCollapsedIds] = useState<string[]>(() =>
        collapsible ? questions.filter(q => q.text.trim()).map(q => q.id) : []
    );
    const allCollapsed = questions.every(q => collapsedIds.includes(q.id));

    const toggleQuestion = (id: string) =>
        setCollapsedIds(ids => (ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id]));

    const addQuestion = () => onChange([...questions, createEmptyQuestion()]);

    const removeQuestion = (id: string) => {
        if (questions.length > 1) onChange(questions.filter(q => q.id !== id));
    };

    const moveQuestion = (index: number, offset: -1 | 1) => {
        const next = [...questions];
        [next[index], next[index + offset]] = [next[index + offset], next[index]];
        onChange(next);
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
        <div className={collapsible ? 'space-y-2' : 'space-y-4'}>
            {collapsible && questions.length > 1 && (
                <div className="flex justify-end">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setCollapsedIds(allCollapsed ? [] : questions.map(q => q.id))}
                    >
                        {allCollapsed ? 'Rozwiń wszystkie' : 'Zwiń wszystkie'}
                    </Button>
                </div>
            )}
            {questions.map((question, qIndex) => {
                const collapsed = collapsible && collapsedIds.includes(question.id);
                return (
                <div key={question.id} className={cn('rounded-lg border space-y-4', collapsed ? 'px-4 py-1' : 'p-4')}>
                    <div className={cn('flex gap-4', collapsed ? 'items-center' : 'items-start')}>
                        <div className="min-w-0 flex-1 space-y-4">
                            {collapsible && (
                                <button
                                    type="button"
                                    aria-expanded={!collapsed}
                                    onClick={() => toggleQuestion(question.id)}
                                    className="flex w-full items-center gap-2 py-2 text-left text-sm"
                                >
                                    {collapsed
                                        ? <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        : <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />}
                                    <span className="min-w-0 flex-1 truncate font-medium">
                                        {qIndex + 1}. {question.text.trim() || 'Pytanie bez treści'}
                                    </span>
                                    {collapsed && (validateSurveyQuestions([question]) ? (
                                        <span className="shrink-0 text-xs font-medium text-destructive">Do uzupełnienia</span>
                                    ) : (
                                        <span className="shrink-0 text-xs text-muted-foreground">
                                            {question.type === 'closed' ? 'Zamknięte' : 'Otwarte'}
                                            {question.required && ' · wymagane'}
                                        </span>
                                    ))}
                                </button>
                            )}

                            {!collapsed && (<>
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
                            </>)}
                        </div>

                        {questions.length > 1 && (
                            <div className={cn('flex', !collapsed && 'flex-col')}>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Przesuń pytanie ${qIndex + 1} wyżej`}
                                    disabled={qIndex === 0}
                                    onClick={() => moveQuestion(qIndex, -1)}
                                >
                                    <ArrowUp className="h-4 w-4" />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Przesuń pytanie ${qIndex + 1} niżej`}
                                    disabled={qIndex === questions.length - 1}
                                    onClick={() => moveQuestion(qIndex, 1)}
                                >
                                    <ArrowDown className="h-4 w-4" />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Usuń pytanie ${qIndex + 1}`}
                                    onClick={() => removeQuestion(question.id)}
                                >
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
                );
            })}

            <Button variant="outline" onClick={addQuestion} className="w-full">
                <PlusCircle className="mr-2 h-4 w-4" />
                Dodaj pytanie
            </Button>
        </div>
    );
}
