import {useI18n} from './I18nProvider';

type Props = {
  crowd: boolean;
  onChange: (crowd: boolean) => void;
  surface: 'map' | '3d';
  unavailable: boolean;
  localRenderer: boolean;
};

export default function CrowdControls({crowd, onChange, surface, unavailable, localRenderer}: Props) {
  const {t} = useI18n();
  const disabled = surface !== '3d' || unavailable || localRenderer;
  const status = surface !== '3d' ? 'crowd.open3d' : disabled ? 'crowd.unavailable' : 'crowd.note';

  return <div className="crowd-controls" role="group" aria-label={t('crowd.ariaLabel')}>
    <div><strong>{t('crowd.heading')}</strong><span>{t('crowd.description')}</span></div>
    <div className="crowd-toggle">
      {([{value: false, label: 'crowd.empty'}, {value: true, label: 'crowd.filled'}] as const).map(option =>
        <button key={option.label} aria-pressed={crowd === option.value} disabled={disabled} onClick={() => onChange(option.value)}>
          {t(option.label)}
        </button>,
      )}
    </div>
    <small>{t(status)}</small>
  </div>;
}
