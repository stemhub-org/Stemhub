import { ArrowRight } from "lucide-react";
import { describeChange, type ChangeView } from "@/lib/mixerDiff";
import type { MixerDiffChange } from "@/types/project";

function Levels({ levels }: { levels: NonNullable<ChangeView["levels"]> }) {
    return (
        <span aria-hidden="true" className="change-levels">
            {[levels.before, levels.after].map((level, index) => (
                <i key={index}>
                    <b style={{ width: `${level * 100}%` }} />
                </i>
            ))}
        </span>
    );
}

function ChangeRow({ change }: { change: MixerDiffChange }) {
    // a change of the project file itself has no value to compare
    if (change.insert_index === null) {
        return (
            <li className="change-row">
                <strong>Projet</strong>
                <span className="change-setting">Le fichier du projet a changé, en dehors du mixeur.</span>
            </li>
        );
    }
    const { place, setting, before, after, levels } = describeChange(change);
    return (
        <li className="change-row">
            <strong title={place}>{place}</strong>
            <span className="change-setting">{setting}</span>
            {levels && <Levels levels={levels} />}
            <span className="change-values">
                <span title={before}>{before}</span>
                <ArrowRight size={13} aria-label="devient" />
                <b title={after}>{after}</b>
            </span>
        </li>
    );
}

/** Mixer changes, one per line: where, which setting, before and after. */
export function ChangeRows({ changes }: { changes: MixerDiffChange[] }) {
    return (
        <ul className="change-rows">
            {changes.map((change, index) => (
                <ChangeRow key={`${change.type}-${change.insert_index}-${change.slot_index}-${index}`} change={change} />
            ))}
        </ul>
    );
}
