import { QRCodeSVG } from 'qrcode.react';
import { X } from 'lucide-react';

interface Props {
  url: string;
  /** Código grande abaixo do QR (opcional). */
  code?: string;
  title: string;
  subtitle?: string;
  /** Classe de cor sólida do fundo (ex.: cor da equipe). Padrão: branco. */
  tone?: string;
  onClose: () => void;
}

/** QR Code em tela cheia, para projetar em sala. */
const QrFullscreen = ({ url, code, title, subtitle, tone = 'bg-white text-[#313841]', onClose }: Props) => (
  <div className={`fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 p-8 ${tone}`}>
    <button onClick={onClose} className="absolute right-6 top-6 rounded-full p-2 hover:bg-black/10" aria-label="Fechar">
      <X className="w-6 h-6" />
    </button>
    <div className="text-center">
      {subtitle && <p className="text-lg opacity-80">{subtitle}</p>}
      <h2 className="text-4xl md:text-5xl font-extrabold">{title}</h2>
    </div>
    <div className="rounded-3xl bg-white p-6 shadow-2xl">
      <QRCodeSVG value={url} size={Math.min(520, Math.floor(window.innerHeight * 0.55))} level="H" />
    </div>
    {code && <p className="font-mono text-3xl font-bold tracking-[0.4em]">{code}</p>}
    <p className="text-sm opacity-80">{url.replace(/^https?:\/\//, '')}</p>
  </div>
);

export default QrFullscreen;
