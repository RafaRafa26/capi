"use client"

import { ChevronDownIcon, PlusIcon } from "lucide-react"

import { useEntrySheet } from "@/components/entries/entry-sheet"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function RegisterMenu() {
  const { openEntry } = useEntrySheet()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="lg" aria-label="Registrar" />}>
        <PlusIcon />
        {/* Só o ícone no celular, para o título da página caber numa linha. */}
        <span className="hidden sm:inline">Registrar</span>
        <ChevronDownIcon className="hidden sm:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onClick={() => openEntry("sale")}>
          <span className="size-2 rounded-full bg-positive" aria-hidden />
          Venda
          <DropdownMenuShortcut>V</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openEntry("expense")}>
          <span className="size-2 rounded-full bg-negative" aria-hidden />
          Despesa
          <DropdownMenuShortcut>D</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
