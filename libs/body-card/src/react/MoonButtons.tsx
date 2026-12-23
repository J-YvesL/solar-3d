/** The moon names as buttons, separated like the plain row (", "). */
export function MoonButtons({
  names,
  onSelect,
}: {
  names: readonly string[];
  onSelect: (index: number) => void;
}) {
  return (
    <>
      {names.map((name, i) => (
        <span key={name}>
          {i > 0 && ", "}
          <button type="button" className="fact-link" onClick={() => onSelect(i)}>
            {name}
          </button>
        </span>
      ))}
    </>
  );
}
