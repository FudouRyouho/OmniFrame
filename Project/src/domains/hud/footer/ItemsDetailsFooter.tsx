import Button from "@shared/components/controls/Button";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";

const ACTIONS = ["Build", "Similar", "Wiki"];

const ItemsDetailsFooter = () => (
  <>
    {ACTIONS.map((action) => (
      <UnavailableHint key={action} hint={NOT_IMPLEMENTED}>
        <Button disabled>{action}</Button>
      </UnavailableHint>
    ))}
  </>
);

export default ItemsDetailsFooter;
