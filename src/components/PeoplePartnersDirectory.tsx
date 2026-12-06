import React, { useState } from 'react';
import { ArrowLeft, Building2, Edit3, Plus, Trash2, Users, X } from 'lucide-react';
import { Partner, Person, Project } from '../types/weekflow';
import { ConfirmActionRequest } from './ConfirmActionModal';

export const PARTNER_KIND_LABELS: Record<Partner['kind'], string> = {
  broker: 'Брокер',
  bank: 'Банк',
  payment_provider: 'Платёжный провайдер',
  counterparty: 'Контрагент',
};

interface PeoplePartnersDirectoryProps {
  partners: Partner[];
  people: Person[];
  projects: Project[];
  standalone?: boolean;
  onBack?: () => void;
  onAddPartner: (partner: Omit<Partner, 'id'>) => void;
  onUpdatePartner: (partnerId: string, patch: Partial<Omit<Partner, 'id'>>) => void;
  onDeletePartner: (partnerId: string) => void;
  onAddPerson: (name: string, role: string, phone?: string, telegram?: string) => Person;
  onUpdatePerson: (
    personId: string,
    patch: Partial<Pick<Person, 'name' | 'role' | 'phone' | 'telegram'>>
  ) => void;
  onDeletePerson: (personId: string) => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
}

export const PeoplePartnersDirectory: React.FC<PeoplePartnersDirectoryProps> = ({
  partners,
  people,
  projects,
  standalone = false,
  onBack,
  onAddPartner,
  onUpdatePartner,
  onDeletePartner,
  onAddPerson,
  onUpdatePerson,
  onDeletePerson,
  onRequestConfirm,
}) => {
  // Partner creation & editing state
  const [showAddPartner, setShowAddPartner] = useState(false);
  const [editingPartnerId, setEditingPartnerId] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState('');
  const [partnerKind, setPartnerKind] = useState<Partner['kind']>('bank');
  const [partnerSummary, setPartnerSummary] = useState('');
  const [partnerConstraints, setPartnerConstraints] = useState('');
  const [partnerProjectIds, setPartnerProjectIds] = useState<string[]>([]);

  // People creation & editing state
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [personName, setPersonName] = useState('');
  const [personRole, setPersonRole] = useState('');
  const [personPhone, setPersonPhone] = useState('');
  const [personTelegram, setPersonTelegram] = useState('');

  const resetPartnerForm = () => {
    setPartnerName('');
    setPartnerKind('bank');
    setPartnerSummary('');
    setPartnerConstraints('');
    setPartnerProjectIds([]);
    setShowAddPartner(false);
    setEditingPartnerId(null);
  };

  const startEditPartner = (partner: Partner) => {
    setShowAddPartner(false);
    setEditingPartnerId(partner.id);
    setPartnerName(partner.name);
    setPartnerKind(partner.kind);
    setPartnerSummary(partner.summary);
    setPartnerConstraints(partner.constraints ?? '');
    setPartnerProjectIds(partner.projectIds);
  };

  const handleSavePartner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerName.trim()) return;
    const payload = {
      name: partnerName.trim(),
      kind: partnerKind,
      summary: partnerSummary.trim(),
      constraints: partnerConstraints.trim() || undefined,
      projectIds: partnerProjectIds,
      verificationStatus: 'confirmed' as const,
    };

    if (editingPartnerId) {
      onUpdatePartner(editingPartnerId, payload);
    } else {
      onAddPartner(payload);
    }
    resetPartnerForm();
  };

  const togglePartnerProject = (projectId: string) => {
    setPartnerProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId]
    );
  };

  const resetPersonForm = () => {
    setPersonName('');
    setPersonRole('');
    setPersonPhone('');
    setPersonTelegram('');
    setShowAddPerson(false);
    setEditingPersonId(null);
  };

  const startEditPerson = (person: Person) => {
    setShowAddPerson(false);
    setEditingPersonId(person.id);
    setPersonName(person.name);
    setPersonRole(person.role);
    setPersonPhone(person.phone ?? '');
    setPersonTelegram(person.telegram ?? '');
  };

  const handleSavePerson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim()) return;
    const patchPayload = {
      name: personName.trim(),
      role: personRole.trim() || 'Участник',
      phone: personPhone.trim() || undefined,
      telegram: personTelegram.trim() || undefined,
    };
    if (editingPersonId) {
      onUpdatePerson(editingPersonId, patchPayload);
    } else {
      onAddPerson(patchPayload.name, patchPayload.role, patchPayload.phone, patchPayload.telegram);
    }
    resetPersonForm();
  };

  return (
    <div className="space-y-6">
      {standalone && (
        <>
          {onBack && (
            <div>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[44px] px-3 py-2 -ml-2 rounded-xl text-sm font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-surface)] flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Назад</span>
              </button>
            </div>
          )}
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--wf-ink)]">
              Люди и партнёры
            </h1>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Справочник команды, исполнителей, банков и контрагентов — связаны с задачами и проектами
            </p>
          </div>
        </>
      )}

      {/* Partners Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-[var(--wf-accent-text)]" />
              <span>Партнёры, банки и контрагенты ({partners.length})</span>
            </h2>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Сущности связи для проектов — не смешиваются со списком проектов
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetPartnerForm();
              setShowAddPartner(true);
            }}
            className="min-h-[38px] px-3.5 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить партнёра</span>
          </button>
        </div>

        {(showAddPartner || editingPartnerId) && (
          <form
            onSubmit={handleSavePartner}
            className="bg-[var(--wf-surface)] border border-[var(--wf-accent)]/50 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[var(--wf-ink)]">
                {editingPartnerId ? 'Редактировать партнёра' : 'Новый партнёр / банк'}
              </h3>
              <button
                type="button"
                onClick={resetPartnerForm}
                aria-label="Отменить редактирование партнёра"
                className="text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                placeholder="Название (например, Совкомбанк / Vaultody)"
                required
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-sm"
              />
              <select
                aria-label="Тип партнёра"
                value={partnerKind}
                onChange={(e) => setPartnerKind(e.target.value as Partner['kind'])}
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium"
              >
                {Object.entries(PARTNER_KIND_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={2}
              value={partnerSummary}
              onChange={(e) => setPartnerSummary(e.target.value)}
              placeholder="Роль, условия или текущий статус работы с партнёром…"
              className="w-full px-3 py-2 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs sm:text-sm"
            />

            <input
              type="text"
              value={partnerConstraints}
              onChange={(e) => setPartnerConstraints(e.target.value)}
              placeholder="Ограничения и примечания (опционально, например, лимиты или комплаенс)"
              className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
            />

            {projects.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[var(--wf-muted)]">Связанные проекты:</p>
                <div className="flex flex-wrap gap-1.5">
                  {projects.map((p) => {
                    const linked = partnerProjectIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePartnerProject(p.id)}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          linked
                            ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)]'
                            : 'border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-muted)]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold cursor-pointer"
              >
                {editingPartnerId ? 'Сохранить изменения' : 'Добавить партнёра'}
              </button>
              <button
                type="button"
                onClick={resetPartnerForm}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          </form>
        )}

        {partners.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {partners.map((partner) => (
              <div
                key={partner.id}
                className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-xl p-3.5 space-y-2 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-[var(--wf-ink)] text-sm block">
                        {partner.name}
                      </span>
                      <span className="text-[11px] text-[var(--wf-accent-text)] font-medium">
                        {PARTNER_KIND_LABELS[partner.kind]}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditPartner(partner)}
                        aria-label={`Редактировать партнёра «${partner.name}»`}
                        className="w-8 h-8 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-ink)] flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestConfirm({
                            title: `Удалить партнёра «${partner.name}»?`,
                            description:
                              'Запись о партнёре будет удалена и отвязана от связанных проектов.',
                            confirmLabel: 'Удалить партнёра',
                            tone: 'danger',
                            onConfirm: () => onDeletePartner(partner.id),
                          })
                        }
                        aria-label={`Удалить партнёра «${partner.name}»`}
                        className="w-8 h-8 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-danger-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {partner.summary && (
                    <p className="text-xs text-[var(--wf-muted)] leading-relaxed">
                      {partner.summary}
                    </p>
                  )}
                  {partner.constraints && (
                    <p className="text-[11px] text-[var(--wf-warn-text)] bg-[var(--wf-warn-bg)] rounded-lg px-2 py-1">
                      {partner.constraints}
                    </p>
                  )}
                </div>

                {partner.projectIds.length > 0 && (
                  <p className="text-[11px] text-[var(--wf-muted)] pt-2 border-t border-[var(--wf-surface-muted)]">
                    Проекты:{' '}
                    {partner.projectIds
                      .map((id) => projects.find((p) => p.id === id)?.name)
                      .filter(Boolean)
                      .join(', ') || 'нет'}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-xl p-4 text-xs text-[var(--wf-muted)]">
            Партнёры и контрагенты пока не добавлены.
          </div>
        )}
      </section>

      {/* People Directory Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[var(--wf-accent-text)]" />
              <span>Люди и команда ({people.length})</span>
            </h2>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Участники для поручений задач, встреч и контроля договорённостей
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetPersonForm();
              setShowAddPerson(true);
            }}
            className="min-h-[38px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить человека</span>
          </button>
        </div>

        {(showAddPerson || editingPersonId) && (
          <form
            onSubmit={handleSavePerson}
            className="bg-[var(--wf-surface)] border border-[var(--wf-accent)]/50 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[var(--wf-ink)]">
                {editingPersonId ? 'Редактировать участника' : 'Новый человек / исполнитель'}
              </h3>
              <button
                type="button"
                onClick={resetPersonForm}
                aria-label="Отменить редактирование человека"
                className="text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder="Имя или контакт (например, Аркадий)"
                required
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-sm"
              />
              <input
                type="text"
                value={personRole}
                onChange={(e) => setPersonRole(e.target.value)}
                placeholder="Роль / зона ответственности"
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={personPhone}
                onChange={(e) => setPersonPhone(e.target.value)}
                placeholder="Телефон (необязательно)"
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
              />
              <input
                type="text"
                value={personTelegram}
                onChange={(e) => setPersonTelegram(e.target.value)}
                placeholder="Telegram @username (необязательно)"
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold cursor-pointer"
              >
                {editingPersonId ? 'Сохранить' : 'Добавить'}
              </button>
              <button
                type="button"
                onClick={resetPersonForm}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {people.map((person) => (
            <div
              key={person.id}
              className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-xl p-3.5 space-y-1.5 flex items-start justify-between gap-2"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-semibold text-[var(--wf-ink)] truncate">
                  {person.name}
                  {person.isOwner && (
                    <span className="ml-1.5 text-[11px] font-medium text-[var(--wf-accent-text)]">
                      · Вы
                    </span>
                  )}
                </p>
                <p className="text-xs text-[var(--wf-muted)] truncate">{person.role || 'Участник'}</p>
                {(person.phone || person.telegram) && (
                  <div className="text-[11px] text-[var(--wf-accent-text)] flex flex-wrap gap-2 pt-0.5">
                    {person.phone && <span>📞 {person.phone}</span>}
                    {person.telegram && <span>💬 {person.telegram}</span>}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => startEditPerson(person)}
                  aria-label={`Редактировать «${person.name}»`}
                  className="w-8 h-8 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-ink)] flex items-center justify-center cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                {!person.isOwner && (
                  <button
                    type="button"
                    onClick={() =>
                      onRequestConfirm({
                        title: `Удалить «${person.name}» из справочника?`,
                        description:
                          'Задачи, которые были на него назначены, перейдут на вас как владельца контура.',
                        confirmLabel: 'Удалить участника',
                        tone: 'danger',
                        onConfirm: () => onDeletePerson(person.id),
                      })
                    }
                    aria-label={`Удалить «${person.name}»`}
                    className="w-8 h-8 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-danger-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
