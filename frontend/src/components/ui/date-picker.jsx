import * as React from "react"
import { format, parse, isValid } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Calendar as CalendarIcon } from "lucide-react"
import ReactCalendar from "react-calendar"
import "react-calendar/dist/Calendar.css"
import "@/styles/datepicker.css"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

const DatePicker = React.forwardRef(({ value, onChange, placeholder = "dd/mm/aaaa", className, maxDate, minDate, classNameIcon, ...props }, ref) => {
  const [open, setOpen] = React.useState(false)
  const [inputValue, setInputValue] = React.useState("")
  const wrapRef = React.useRef(null)

  // Converte valor ISO (YYYY-MM-DD) para objeto Date
  const parseDate = (val) => {
    if (!val) return null
    if (val instanceof Date) return val
    const parsed = parse(val, "yyyy-MM-dd", new Date())
    return isValid(parsed) ? parsed : null
  }

  const selectedDate = parseDate(value)

  // Formato de exibição (DD/MM/YYYY)
  const displayValue = selectedDate
    ? format(selectedDate, "dd/MM/yyyy", { locale: ptBR })
    : ""

  // Sincroniza inputValue quando value muda externamente
  React.useEffect(() => {
    setInputValue(displayValue)
  }, [displayValue])

  // Fecha ao clicar fora
  React.useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [])

  // Manipula digitação manual
  const handleInputChange = (e) => {
    const val = e.target.value
    setInputValue(val)

    // Tenta parsear formato DD/MM/YYYY
    if (val.length === 10 && val[2] === "/" && val[5] === "/") {
      const parsed = parse(val, "dd/MM/yyyy", new Date())
      if (isValid(parsed)) {
        const iso = format(parsed, "yyyy-MM-dd")
        onChange?.(iso)
      }
    }
  }

  // Manipula seleção no calendário
  const handleDateSelect = (date) => {
    if (date) {
      const iso = format(date, "yyyy-MM-dd")
      onChange?.(iso)
      setOpen(false)
    }
  }

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <CalendarIcon className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none", classNameIcon)} />
        <input
          ref={ref}
          type="text"
          value={inputValue}
          onChange={handleInputChange}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className={cn(
            "flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 pl-9 text-sm",
            "ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2",
            "disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
          {...props}
        />
      </div>

      {open && (
        <div className="absolute z-50 top-full left-0 mt-1 bg-white border border-border rounded-md shadow-lg" style={{ width: "300px", minHeight: "350px" }}>
          <ReactCalendar
            value={selectedDate}
            onChange={handleDateSelect}
            locale="pt-BR"
            maxDate={maxDate}
            minDate={minDate}
            className="datepicker-calendar"
            tileClassName={({ date, view }) => {
              if (view === "month") {
                if (
                  selectedDate &&
                  date.toDateString() === selectedDate.toDateString()
                ) {
                  return "selected"
                }
                if (date.toDateString() === new Date().toDateString()) {
                  return "today"
                }
              }
              return null
            }}
          />
          <div className="flex justify-center p-2 border-t border-border">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                handleDateSelect(new Date())
                setOpen(false)
              }}
              className="text-xs h-6 px-2 text-green-600 border-green-300 hover:bg-green-600 hover:text-white"
            >
              Hoje
            </Button>
          </div>
        </div>
      )}
    </div>
  )
})

DatePicker.displayName = "DatePicker"

export { DatePicker }
