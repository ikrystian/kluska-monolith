'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Download, FileJson, Loader2, Upload } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useCollection, useCreateDoc } from '@/lib/db-hooks';
import {
  MAX_SURVEY_FILE_BYTES,
  parseSurveyJson,
  type ImportedSurvey,
  type ImportedSurveyStatus,
} from '@/lib/survey-import';

interface Athlete {
  id: string;
  name: string;
  email: string;
}

interface SurveyImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trainerId: string;
  trainerName: string;
  onImported: () => void;
}

export const SAMPLE_SURVEY_URL = '/examples/ankieta-przykladowa.json';

export function SurveyImportDialog({ open, onOpenChange, trainerId, trainerName, onImported }: SurveyImportDialogProps) {
  const { toast } = useToast();
  const { createDoc, isLoading: saving } = useCreateDoc();
  const fileInput = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState('');
  const [survey, setSurvey] = useState<ImportedSurvey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<ImportedSurveyStatus>('active');
  const [selectedAthletes, setSelectedAthletes] = useState<string[]>([]);

  const { data: athletes, isLoading: athletesLoading } = useCollection<Athlete>(
    open ? 'users' : null,
    { role: 'athlete', trainerId }
  );

  // Zamknięcie dialogu czyści wczytany plik, żeby kolejny import zaczynał od zera.
  useEffect(() => {
    if (open) return;
    setFileName('');
    setSurvey(null);
    setError(null);
    setStatus('active');
    setSelectedAthletes([]);
  }, [open]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setSurvey(null);
    if (file.size > MAX_SURVEY_FILE_BYTES) {
      setError(`Plik jest za duży (maksymalnie ${MAX_SURVEY_FILE_BYTES / 1024} KB).`);
      return;
    }
    const result = parseSurveyJson(await file.text());
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setError(null);
    setSurvey(result.survey);
    setStatus(result.survey.status ?? 'active');
  };

  const toggleAthlete = (athleteId: string) => {
    setSelectedAthletes(prev => (prev.includes(athleteId) ? prev.filter(id => id !== athleteId) : [...prev, athleteId]));
  };

  const handleImport = async () => {
    if (!survey) return;
    if (selectedAthletes.length === 0) {
      toast({ title: 'Błąd', description: 'Musisz wybrać co najmniej jednego sportowca', variant: 'destructive' });
      return;
    }
    try {
      await createDoc('surveys', {
        title: survey.title,
        description: survey.description,
        trainerId,
        trainerName: trainerName || 'Trener',
        questions: survey.questions,
        assignedAthleteIds: selectedAthletes,
        status,
      });
      toast({ title: 'Sukces', description: `Zaimportowano ankietę: ${survey.title}` });
      onImported();
      onOpenChange(false);
    } catch (err) {
      console.error('Failed to import survey:', err);
      toast({ title: 'Błąd', description: 'Nie udało się zaimportować ankiety', variant: 'destructive' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={next => !saving && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importuj ankietę z pliku JSON</DialogTitle>
          <DialogDescription>
            Wczytaj plik z tytułem i pytaniami, a potem wybierz sportowców, którzy dostaną ankietę.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={e => {
                void handleFile(e.target.files?.[0]);
                // Pozwala wybrać ten sam plik jeszcze raz po poprawieniu go na dysku.
                e.target.value = '';
              }}
            />
            <Button variant="outline" onClick={() => fileInput.current?.click()} disabled={saving}>
              <Upload className="mr-2 h-4 w-4" />
              {survey || error ? 'Wybierz inny plik' : 'Wybierz plik JSON'}
            </Button>
            <Button variant="ghost" asChild>
              <a href={SAMPLE_SURVEY_URL} download="ankieta-przykladowa.json">
                <Download className="mr-2 h-4 w-4" />
                Pobierz przykładowy plik
              </a>
            </Button>
            {fileName && (
              <span className="flex items-center gap-1 text-sm text-muted-foreground">
                <FileJson className="h-4 w-4" />
                {fileName}
              </span>
            )}
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {survey && (
            <>
              <div className="space-y-3 rounded-lg border p-4">
                <div>
                  <p className="font-semibold">{survey.title}</p>
                  {survey.description && <p className="text-sm text-muted-foreground">{survey.description}</p>}
                </div>
                <ol className="max-h-48 space-y-1.5 overflow-y-auto text-sm">
                  {survey.questions.map((question, index) => (
                    <li key={question.id} className="flex items-start gap-2">
                      <span className="w-5 shrink-0 text-muted-foreground">{index + 1}.</span>
                      <span className="flex-1">{question.text}</span>
                      <Badge variant="outline" className="shrink-0">
                        {question.type === 'open' ? 'Otwarte' : `Zamknięte (${question.options.length})`}
                      </Badge>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={status} onValueChange={(v: ImportedSurveyStatus) => setStatus(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Aktywna (widoczna dla sportowców)</SelectItem>
                    <SelectItem value="draft">Szkic (niewidoczna)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Przypisz sportowców</Label>
                  {athletes && athletes.length > 0 && (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setSelectedAthletes(athletes.map(a => a.id))}>
                        Zaznacz wszystkich
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setSelectedAthletes([])}>
                        Odznacz
                      </Button>
                    </div>
                  )}
                </div>
                {athletesLoading ? (
                  <div className="flex items-center justify-center py-6">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                ) : athletes && athletes.length > 0 ? (
                  <div className="max-h-52 space-y-2 overflow-y-auto">
                    {athletes.map(athlete => (
                      <div
                        key={athlete.id}
                        className={`flex cursor-pointer items-center space-x-3 rounded-lg border p-2 transition-colors ${
                          selectedAthletes.includes(athlete.id) ? 'border-primary bg-primary/10' : 'hover:bg-secondary'
                        }`}
                        onClick={() => toggleAthlete(athlete.id)}
                      >
                        <Checkbox
                          checked={selectedAthletes.includes(athlete.id)}
                          onCheckedChange={() => toggleAthlete(athlete.id)}
                          onClick={e => e.stopPropagation()}
                        />
                        <div>
                          <p className="text-sm font-medium">{athlete.name}</p>
                          <p className="text-xs text-muted-foreground">{athlete.email}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-4 text-center text-sm text-muted-foreground">Nie masz jeszcze przypisanych sportowców</p>
                )}
                {athletes && athletes.length > 0 && (
                  <p className="text-sm text-muted-foreground">
                    Wybrano: {selectedAthletes.length} z {athletes.length}
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Anuluj
          </Button>
          <Button onClick={handleImport} disabled={!survey || saving}>
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Importowanie...
              </>
            ) : (
              'Importuj ankietę'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
