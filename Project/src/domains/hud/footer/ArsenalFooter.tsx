import { useViewModel } from "@providers/Ensemble/use-view-model";
import { countActiveChannels } from "@shared/view-model";

const ArsenalFooter = () => {
	const active_channel_count = countActiveChannels(useViewModel().entities);
	const label = `Arsenal / ${active_channel_count} canales activos`;

	return (
		<div className="text-[11px] uppercase tracking-widest text-ui-primary/75">
			{label}
		</div>
	);
};

export default ArsenalFooter;
