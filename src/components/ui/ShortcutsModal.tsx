import { Keyboard, X } from 'lucide-react';
import { useWorkstationStore } from '../../store/useWorkstationStore';

const SHORTCUT_GROUPS: {
  title: string;
  items: { keys: string; description: string }[];
}[] = [
  {
    title: 'Transform & Pivot Tools',
    items: [
      { keys: 'Q', description: 'Select mode' },
      { keys: 'W', description: 'Move / Translate gizmo' },
      { keys: 'E', description: 'Rotate gizmo' },
      { keys: 'R', description: 'Scale gizmo' },
      { keys: 'P', description: 'Edit local Pivot (mesh stays stationary)' },
      { keys: 'M', description: 'Toggle 3D Distance Measure tool' },
    ],
  },
  {
    title: 'Simulation & Scene',
    items: [
      { keys: 'Space', description: 'Play / Pause physics & particle simulation' },
      { keys: 'Delete / Backspace', description: 'Delete selected SceneObject' },
      { keys: 'Ctrl + S', description: 'Save .stemcad.json scene' },
      { keys: 'Ctrl + Z', description: 'Undo last edit' },
      { keys: 'Ctrl + Y / Ctrl + Shift + Z', description: 'Redo edit' },
    ],
  },
  {
    title: 'Navigation & Help',
    items: [
      { keys: 'Left Drag / Right Drag', description: 'Orbit / Pan 3D viewport' },
      { keys: 'Scroll Wheel', description: 'Zoom viewport' },
      { keys: '?', description: 'Toggle this shortcuts modal' },
      { keys: 'Ctrl + ,', description: 'Open Preferences' },
      { keys: 'Esc', description: 'Close modal or exit Measure mode' },
    ],
  },
];

export function ShortcutsModal() {
  const open = useWorkstationStore((s) => s.shortcutsModalOpen);
  const setOpen = useWorkstationStore((s) => s.setShortcutsModalOpen);

  if (!open) return null;

  return (
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-lg border border-zinc-700 bg-zinc-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {group.title}
              </h3>
              <div className="divide-y divide-zinc-800/80 rounded border border-zinc-800 bg-zinc-950/60">
                {group.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between px-3 py-1.5 text-xs"
                  >
                    <span className="text-zinc-300">{item.description}</span>
                    <kbd className="rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-sky-300">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
