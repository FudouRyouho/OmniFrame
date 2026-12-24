import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from "@headlessui/react";

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}

const Select = <T extends string>({ label, value, options, onChange }: SelectProps<T>) => (
  <Listbox value={value} onChange={onChange}>
    <ListboxButton className="wf-select" aria-label={`${label}: ${value}`}>{value}</ListboxButton>
    <ListboxOptions className="wf-select__list" anchor="bottom">
      {options.map((option) => <ListboxOption key={option} value={option}>{option}</ListboxOption>)}
    </ListboxOptions>
  </Listbox>
);

export default Select;
