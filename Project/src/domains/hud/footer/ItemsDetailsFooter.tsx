import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";

const ACTIONS = ["Build", "Similar", "Wiki"];

const ItemsDetailsFooter = () => (
  <>
    {ACTIONS.map((action) => (
      <UnavailableHint key={action} hint={NOT_IMPLEMENTED}>
        <button
          type="button"
          disabled
          className="px-3 py-1 text-[10px] uppercase tracking-wide border border-ui-primary/35 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          {action}
        </button>
      </UnavailableHint>
    ))}
  </>
);

export default ItemsDetailsFooter;
