import { useSearchParams } from "react-router";

/** Todo o nada. Vive en la URL porque lo escribe el pie y lo lee la vista. */
const AdvancedFooter = () => {
  const [params, setParams] = useSearchParams();
  return (
    <label className="wf-check">
      <input
        type="checkbox"
        checked={params.get("conditionals") !== "off"}
        onChange={({ target }) => setParams(target.checked ? {} : { conditionals: "off" }, { replace: true })}
      />
      Apply conditionals
    </label>
  );
};

export default AdvancedFooter;
