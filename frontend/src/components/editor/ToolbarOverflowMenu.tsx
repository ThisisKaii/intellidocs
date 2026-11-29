import { UploadCloud, Download, FileText, Lock, RefreshCw, UserCog } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ToolButton } from './RibbonControls'

export interface ToolbarExportActions {
  onWord: () => void
  onPdf: () => void
  /** Save to Google Drive (Basic and Pro; locked shows a lock and opens the plans). */
  drive?: { onSave: () => void; syncEnabled: boolean; onToggleSync: () => void; locked: boolean }
}

interface ToolbarOverflowMenuProps {
  disabled: boolean
  exportActions: ToolbarExportActions
  onOpenPersonalization?: () => void
}

const ITEM_STYLE = { display: 'flex', alignItems: 'center', gap: '10px' } as const
const ICON_STYLE = { width: '14px', height: '14px', opacity: 0.75 } as const

/** Export and personalization as one compact right-hand dropdown, so they never wrap the ribbon. */
export function ToolbarOverflowMenu({ disabled, exportActions, onOpenPersonalization }: ToolbarOverflowMenuProps): JSX.Element {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <ToolButton icon={Download} title="Export or Print Document" ariaLabel="Export" disabled={disabled} onClick={() => undefined} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="text-[0.6875rem] uppercase tracking-wide text-muted-foreground">Export</DropdownMenuLabel>
        <DropdownMenuItem onSelect={exportActions.onWord}>
          <span style={ITEM_STYLE}><FileText style={ICON_STYLE} /> Word (.docx)</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={exportActions.onPdf}>
          <span style={ITEM_STYLE}><FileText style={ICON_STYLE} /> PDF (.pdf)</span>
        </DropdownMenuItem>
        {exportActions.drive && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={exportActions.drive.onSave} data-testid="save-to-drive">
              <span style={ITEM_STYLE}>
                <UploadCloud style={ICON_STYLE} /> Save to Google Drive
                {exportActions.drive.locked && <Lock aria-label="Basic and Pro" style={{ ...ICON_STYLE, marginLeft: 'auto' }} />}
              </span>
            </DropdownMenuItem>
            {!exportActions.drive.locked && (
              <DropdownMenuItem onSelect={exportActions.drive.onToggleSync}>
                <span style={ITEM_STYLE}>
                  <RefreshCw style={ICON_STYLE} /> Keep in sync with Drive
                  <span style={{ marginLeft: 'auto', fontSize: '11px', opacity: 0.7 }}>{exportActions.drive.syncEnabled ? 'On' : 'Off'}</span>
                </span>
              </DropdownMenuItem>
            )}
          </>
        )}
        {onOpenPersonalization && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem title="Export or import your personalization profile (.idocprofile)" onSelect={onOpenPersonalization}>
              <span style={ITEM_STYLE}><UserCog style={ICON_STYLE} /> Personalization profile…</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
