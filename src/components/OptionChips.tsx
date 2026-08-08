export function OptionChips({ options }: { options: string[] }) {
  if (options.length === 0) return null;
  return (
    <div className="option-chips">
      {options.map((option) => (
        <span className="chip" key={option}>
          {option}
        </span>
      ))}
    </div>
  );
}
