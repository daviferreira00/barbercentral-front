"use client"

import { useEffect, useMemo, useState } from "react"
import { Loader2 } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { http } from "@/shared/lib/http"
import { cleanDate, getStatusLabel, getStatusStyle, type EnrichedAppointment } from "../types"

interface SearchCustomer {
  id: string
  name: string
  phone: string
  email?: string | null
}

interface CustomerAppointment {
  id: string
  date: string
  start_time: string
  end_time: string
  status: string
  professional_name: string
  services_list: string
  total_price: number
}

interface Props {
  // Recebe o agendamento completo para abrir no modal de detalhes da agenda
  onSelectAppointment: (app: EnrichedAppointment) => void
  // Classe do botão da lupa (desktop e mobile têm estilos diferentes)
  triggerClassName?: string
}

const formatCurrency = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

const formatDate = (dateStr: string) => {
  const [y, m, d] = cleanDate(dateStr).split("-").map(Number)
  if (!y) return dateStr
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" })
}

// Lupa da agenda: busca um cliente e lista todos os agendamentos dele (passados e futuros)
export function CustomerAppointmentsSearch({ onSelectAppointment, triggerClassName }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchCustomer[]>([])
  const [searching, setSearching] = useState(false)

  const [customer, setCustomer] = useState<SearchCustomer | null>(null)
  const [appointments, setAppointments] = useState<CustomerAppointment[]>([])
  const [loadingApps, setLoadingApps] = useState(false)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Busca com debounce (a API exige no mínimo 3 caracteres)
  useEffect(() => {
    if (customer) return
    const q = query.trim()
    if (q.length < 3) {
      setResults([])
      setSearching(false)
      return
    }
    setSearching(true)
    const t = setTimeout(async () => {
      const res = await http.get<SearchCustomer[]>(`/customers/search?q=${encodeURIComponent(q)}`)
      setSearching(false)
      setResults(res.data || [])
    }, 300)
    return () => clearTimeout(t)
  }, [query, customer])

  const loadAppointments = async (c: SearchCustomer) => {
    setLoadingApps(true)
    setError(null)
    const res = await http.get<CustomerAppointment[]>(`/customers/${c.id}/appointments`)
    setLoadingApps(false)
    if (res.error) {
      setError(res.error.message)
      return
    }
    setAppointments(res.data || [])
  }

  // Recarrega ao reabrir, para refletir mudanças feitas no modal de detalhes
  useEffect(() => {
    if (open && customer) loadAppointments(customer)
  }, [open])

  const selectCustomer = (c: SearchCustomer) => {
    setCustomer(c)
    loadAppointments(c)
  }

  const backToSearch = () => {
    setCustomer(null)
    setAppointments([])
    setError(null)
  }

  const { upcoming, past } = useMemo(() => {
    const now = new Date()
    const upcoming: CustomerAppointment[] = []
    const past: CustomerAppointment[] = []
    for (const a of appointments) {
      const [y, m, d] = cleanDate(a.date).split("-").map(Number)
      const [hh, mm] = (a.end_time || a.start_time || "00:00").split(":").map(Number)
      const end = new Date(y, m - 1, d, hh || 0, mm || 0)
      if (end >= now) upcoming.push(a)
      else past.push(a)
    }
    const key = (a: CustomerAppointment) => `${cleanDate(a.date)} ${a.start_time}`
    upcoming.sort((a, b) => key(a).localeCompare(key(b)))
    past.sort((a, b) => key(b).localeCompare(key(a)))
    return { upcoming, past }
  }, [appointments])

  const openAppointment = async (a: CustomerAppointment) => {
    setOpeningId(a.id)
    const res = await http.get<EnrichedAppointment>(`/appointments/${a.id}`)
    setOpeningId(null)
    if (res.error || !res.data) {
      alert(res.error?.message || "Não foi possível abrir o agendamento.")
      return
    }
    setOpen(false)
    onSelectAppointment({
      ...res.data,
      customer_id: res.data.customer_id || customer?.id,
      customer_name: res.data.customer_name || customer?.name,
      customer_phone: res.data.customer_phone || customer?.phone,
      customer_email: res.data.customer_email || customer?.email || undefined,
      services: res.data.services || [],
    })
  }

  const renderAppointment = (a: CustomerAppointment) => (
    <button
      key={a.id}
      type="button"
      onClick={() => openAppointment(a)}
      disabled={openingId !== null}
      className="w-full text-left rounded-xl border border-slate-100 bg-white p-3 hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] transition disabled:opacity-60"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-800 capitalize">
            {formatDate(a.date)} · {a.start_time.substring(0, 5)}
          </p>
          <p className="text-xs text-slate-500 truncate">{a.services_list}</p>
          <p className="text-[11px] text-slate-400">
            {a.professional_name} · {formatCurrency(a.total_price || 0)}
          </p>
        </div>
        {openingId === a.id ? (
          <Loader2 className="h-4 w-4 animate-spin text-slate-400 shrink-0" />
        ) : (
          <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${getStatusStyle(a.status)}`}>
            {getStatusLabel(a.status)}
          </span>
        )}
      </div>
    </button>
  )

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buscar agendamentos de um cliente"
        title="Buscar agendamentos de um cliente"
        className={
          triggerClassName ||
          "flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900"
        }
      >
        <i className="ti ti-search" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] w-[calc(100%-1.5rem)] max-w-lg flex-col gap-3 p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-extrabold text-slate-800">
              {customer ? "Agendamentos do cliente" : "Buscar cliente"}
            </DialogTitle>
          </DialogHeader>

          {!customer ? (
            <>
              <div className="relative">
                <i className="ti ti-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Nome ou telefone do cliente"
                  className="pl-9"
                />
              </div>

              <div className="-mx-1 flex-1 space-y-1.5 overflow-y-auto px-1">
                {query.trim().length < 3 ? (
                  <p className="py-6 text-center text-xs text-slate-400">Digite pelo menos 3 letras para buscar.</p>
                ) : searching ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                  </div>
                ) : results.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">Nenhum cliente encontrado.</p>
                ) : (
                  results.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => selectCustomer(c)}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-100 bg-white p-3 text-left hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] transition"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-800">{c.name}</p>
                        <p className="text-xs text-slate-500">{c.phone}</p>
                      </div>
                      <i className="ti ti-chevron-right text-slate-400" />
                    </button>
                  ))
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3">
                <button
                  type="button"
                  onClick={backToSearch}
                  aria-label="Voltar para a busca"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                >
                  <i className="ti ti-arrow-left" />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-800">{customer.name}</p>
                  <p className="text-xs text-slate-500">{customer.phone}</p>
                </div>
              </div>

              <div className="-mx-1 flex-1 space-y-4 overflow-y-auto px-1">
                {loadingApps ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                  </div>
                ) : error ? (
                  <p className="py-6 text-center text-xs text-red-500">{error}</p>
                ) : appointments.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">Este cliente ainda não tem agendamentos.</p>
                ) : (
                  <>
                    <section className="space-y-1.5">
                      <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                        Próximos ({upcoming.length})
                      </h3>
                      {upcoming.length === 0 ? (
                        <p className="text-xs text-slate-400">Nenhum agendamento futuro.</p>
                      ) : (
                        upcoming.map(renderAppointment)
                      )}
                    </section>
                    <section className="space-y-1.5">
                      <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                        Anteriores ({past.length})
                      </h3>
                      {past.length === 0 ? (
                        <p className="text-xs text-slate-400">Nenhum agendamento anterior.</p>
                      ) : (
                        past.map(renderAppointment)
                      )}
                    </section>
                  </>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
