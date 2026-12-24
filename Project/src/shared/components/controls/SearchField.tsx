interface SearchFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

const SearchField = ({ label, value, onChange, placeholder = "Search...", disabled }: SearchFieldProps) => (
  <label className="wf-search">
    <input
      type="search"
      aria-label={label}
      placeholder={placeholder}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10" cy="10" r="6.5" />
      <path d="m15 15 7 7" />
    </svg>
  </label>
);

export default SearchField;
