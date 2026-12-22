/** Logo e nome da instituição no topo da atividade ou prova. */
const ActivityHeaderBrand = ({ institution, cls }: { institution?: { name: string; logo: string | null }; cls?: { name: string; subject: string | null } }) => {
  if (!institution) return null;
  return (
    <div className="mb-4 flex items-center gap-3">
      {institution.logo && <span className="grid h-12 max-w-32 place-items-center rounded-lg bg-white p-1.5"><img src={institution.logo} alt={`Logo de ${institution.name}`} className="max-h-full max-w-full object-contain" /></span>}
      <div className="min-w-0 text-xs text-muted-foreground">
        <p className="truncate font-semibold text-foreground">{institution.name}</p>
        {cls && <p className="truncate">{[cls.subject, cls.name].filter(Boolean).join(' · ')}</p>}
      </div>
    </div>
  );
};
export default ActivityHeaderBrand;
