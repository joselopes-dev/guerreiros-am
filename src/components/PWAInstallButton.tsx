import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#36d69d]/60 bg-[#0d2722]/90 font-bold uppercase tracking-wider text-[#9ffae0] transition hover:border-[#36d69d] hover:bg-[#143a33] ${
          compact ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
        }`}
      >
        <Download className="h-3.5 w-3.5 text-[#36d69d]" />
        Instalar Tela Cheia
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#36d69d]/60 bg-[#0d2722]/90 font-bold uppercase tracking-wider text-[#9ffae0] transition hover:border-[#36d69d] hover:bg-[#143a33] ${
            compact ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
          }`}
        >
          <Smartphone className="h-3.5 w-3.5 text-[#36d69d]" />
          Tela Cheia no iPhone
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a14]/88 p-4 backdrop-blur-md"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-[#f4c553]/65 bg-[#0e1528] p-5 text-left shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-black uppercase tracking-wider text-[#ffe599]">
                  Rodar Sem Barra no iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg border border-white/15 bg-white/5 p-1 text-[#d8ccb8] hover:text-white"
                  aria-label="Fechar"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-[#e5d8c2]">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f4c553]/20 font-bold text-[#ffe599]">
                    1
                  </span>
                  <span>
                    Toque no botão <strong className="inline-flex items-center gap-1 text-[#7ff5c8]"><Share className="inline h-3.5 w-3.5" /> Compartilhar</strong> na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f4c553]/20 font-bold text-[#ffe599]">
                    2
                  </span>
                  <span>
                    Escolha <strong className="text-[#ffe599]">Adicionar à Tela de Início</strong> e toque em <strong className="text-[#ffe599]">Adicionar</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f4c553]/20 font-bold text-[#ffe599]">
                    3
                  </span>
                  <span>
                    Abra o ícone <strong className="text-[#ffe599]">Chefões AM</strong> da sua tela inicial para jogar em tela cheia sem barra de navegação.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] py-2 text-xs font-black uppercase tracking-wider text-[#140e1a]"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
