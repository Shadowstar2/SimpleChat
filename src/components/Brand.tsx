type BrandProps = { className?: string };

export default function Brand({ className = '' }: BrandProps) {
  return <img className={className} src="/simplechat-mark.svg" alt="SimpleChat logo" />;
}
