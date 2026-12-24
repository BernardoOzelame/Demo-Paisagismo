import * as Popover from '@radix-ui/react-popover'
import { MoreVertical } from 'lucide-react'
import { cn } from '@/lib/utils'

const ITEM_VARIANTS = {
  default: 'text-foreground',
  destructive: 'text-red-600',
  success: 'text-emerald-700',
  warning: 'text-amber-700',
}

function MenuItem({ item }) {
  const variantClass = ITEM_VARIANTS[item.variant ?? 'default'] ?? ITEM_VARIANTS.default
  const buttonClass = cn(
    'group flex w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-sm transition-colors hover:bg-accent/70',
    variantClass,
    item.disabled && 'cursor-not-allowed opacity-50 hover:bg-transparent',
  )

  const content = (
    <button
      type="button"
      className={buttonClass}
      disabled={item.disabled}
      onClick={(e) => {
        e.stopPropagation()
        item.onSelect?.()
      }}
    >
      {item.icon ? (
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-background/80 ring-1 ring-border/70 ">
          <item.icon className="h-4 w-4" />
        </span>
      ) : null}

      <span className="min-w-0 flex-1">
        <span className="block font-medium leading-5">{item.label}</span>
        {item.description ? (
          <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
            {item.description}
          </span>
        ) : null}
      </span>
    </button>
  )

  return item.closeOnSelect === false ? content : <Popover.Close asChild>{content}</Popover.Close>
}

export function ContextMenu({
  items = [],
  sections,
  align = 'end',
  className,
  triggerClassName,
  triggerLabel = '',
  ...props
}) {
  const grupos = sections?.length ? sections : [{ items }]

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={cn(
            'h-10 w-10 rounded flex items-center justify-center text-muted-foreground hover:bg-accent transition-colors',
            triggerClassName,
          )}
          onClick={(e) => e.stopPropagation()}
          aria-label={triggerLabel}
          title={triggerLabel}
          {...props}
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={8}
          className={cn(
            'w-[280px] overflow-hidden rounded-lg border border-border/80 bg-popover/95 p-2 shadow-xl backdrop-blur',
            className,
          )}
        >
          {grupos.map((section, sectionIndex) => (
            <div
              key={`${section.title ?? 'section'}-${sectionIndex}`}
              className={cn(sectionIndex > 0 && 'mt-2 border-t border-border/70 pt-2')}
            >
              {section.title ? (
                <div className={`px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground` }>
                  {section.title}
                </div>
              ) : null}

              <div className="space-y-0.5">
                {(section.items ?? []).map((item, index) => (
                  item.type === 'separator'
                    ? <div key={`separator-${sectionIndex}-${index}`} className="my-1 h-px bg-border/80" />
                    : <MenuItem key={`${item.label}-${sectionIndex}-${index}`} item={item} />
                ))}
              </div>
            </div>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
