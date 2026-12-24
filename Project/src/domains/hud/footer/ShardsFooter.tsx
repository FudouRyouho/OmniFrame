import { bearerAt } from "@shared/types/scene-compose";
import Button from "@shared/components/controls/Button";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";

const ShardsFooter = () => {
  const shards = bearerAt(useEnsemble(), "warframe")?.shards ?? [];
  const { setShard } = useEnsembleActions();
  // Al quitar uno, los demás se corren al lugar libre: siempre se quita el primero.
  const removeAll = () => shards.forEach(() => setShard(0, null));

  return <Button disabled={shards.length === 0} onClick={removeAll}>Remove all</Button>;
};

export default ShardsFooter;
