import { useState } from 'react';
import { useAppState } from '../app/state';
import { clearPreferences } from '../app/storage';
import { IconTrash } from '../components/icons';
import { Button, Card, Notice, PageHeader } from '../components/ui';
import { useI18n } from '../i18n';

export function PrivacyPage() {
  const { t } = useI18n();
  const { dispatch } = useAppState();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader title={t.privacy.title} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {t.privacy.sections.map((section) => (
          <Card key={section.title} className="p-5">
            <h2 className="text-base font-semibold text-slate-900">{section.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{section.text}</p>
          </Card>
        ))}
      </div>
      <Card className="space-y-4 p-5">
        <h2 className="text-base font-semibold text-slate-900">{t.privacy.eraseTitle}</h2>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="danger"
            onClick={() => {
              dispatch({ type: 'reset' });
              setMessage(t.privacy.erasedAnalysis);
            }}
          >
            <IconTrash size={16} />
            {t.privacy.eraseAnalysis}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              clearPreferences();
              dispatch({ type: 'setRemember', value: false });
              setMessage(t.privacy.erasedPrefs);
            }}
          >
            <IconTrash size={16} />
            {t.privacy.erasePrefs}
          </Button>
        </div>
        <div aria-live="polite">{message && <Notice tone="success">{message}</Notice>}</div>
      </Card>
    </div>
  );
}
