/** A picture of the Space bar, for a player who can't read yet (SPEC: Screens, Title). */
export function SpaceBarPicture({ label }: { label: string }) {
  return (
    <div className="space-bar" role="img" aria-label={label}>
      <span aria-hidden="true">{label}</span>
    </div>
  );
}
