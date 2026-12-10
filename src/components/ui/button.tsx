import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/**
 * DS · os botões do backoffice (regras v1.0 de 9 dez 2026).
 *
 * Quatro variantes, todas com as cores e medidas dos tokens em `globals.css`
 * (`.wf-btn…`): nenhum valor hexadecimal vive aqui.
 *
 *   DS-01 primário    `default`             a ação que faz avançar o trabalho; um por ecrã
 *   DS-02 secundário  `outline`, `secondary` o botão por defeito de tudo o resto
 *   DS-03 terciário   `ghost`               Cancelar, Voltar, Limpar filtros
 *   DS-04 destrutivo  `destructive`         contorno; `destructiveSolid` só na confirmação
 *
 * Os nomes antigos das variantes mantêm-se para os ecrãs existentes não
 * mudarem de código. A altura vem de `--btn-height` (40 px, 44 px no
 * telemóvel) em todos os tamanhos; `size` só distingue o botão de ícone.
 *
 * DS-06 · `loading` põe o botão a carregar: mostra a roda e `loadingLabel`
 * ("A emitir…"), não muda de largura e ignora os cliques até acabar.
 */
const buttonVariants = cva("wf-btn", {
  variants: {
    variant: {
      default: "wf-btn--primary",
      destructive: "wf-btn--danger",
      destructiveSolid: "wf-btn--danger-solid",
      outline: "wf-btn--secondary",
      secondary: "wf-btn--secondary",
      ghost: "wf-btn--tertiary",
      link: "wf-btn--tertiary underline underline-offset-4",
      /* Fora das quatro variantes: a confirmação "Copiado" do link VIP. */
      success: "border-green-600 bg-green-600 text-white",
    },
    size: {
      default: "",
      sm: "",
      lg: "",
      icon: "wf-btn--icon",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
})

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  /** DS-06 · a escrita está em curso: roda, largura igual, cliques ignorados. */
  loading?: boolean
  /** O verbo em curso, com reticências: "A emitir…". */
  loadingLabel?: string
}

const blockClick = (event: React.MouseEvent) => event.preventDefault()

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, loadingLabel, onClick, children, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size, className }))
    if (asChild) {
      return (
        <Slot className={classes} ref={ref} onClick={onClick} {...props}>
          {children}
        </Slot>
      )
    }
    /* As duas legendas ocupam a mesma célula: o botão tem sempre a largura da
       maior, por isso não salta quando passa a "A emitir…". */
    const stacked = loadingLabel !== undefined
    return (
      <button
        className={classes}
        ref={ref}
        aria-busy={loading || undefined}
        /* O botão também é usado em componentes de servidor, que não podem
           receber funções: só há um manipulador próprio enquanto carrega. */
        onClick={loading ? blockClick : onClick}
        {...props}
      >
        {stacked ? (
          <span className="wf-btn__stack">
            <span className={loading ? "wf-btn__off" : undefined} aria-hidden={loading || undefined}>
              {children}
            </span>
            <span className={loading ? undefined : "wf-btn__off"} aria-hidden={!loading || undefined}>
              <span className="wf-btn__spinner" aria-hidden="true" />
              {loadingLabel}
            </span>
          </span>
        ) : (
          <>
            {loading && <span className="wf-btn__spinner" aria-hidden="true" />}
            {children}
          </>
        )}
      </button>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
