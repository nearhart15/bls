import { deckIssue, type PinDeck, type PinState } from "../data/pinfall/pinfall-data";
import { PIN_POINTS, type PinfallRegion } from "../data/pinfall/pinfall-photo";

export function drawPreview(
  canvas: HTMLCanvasElement,
  bitmap: ImageBitmap,
  regions: PinfallRegion[],
  activeGame: number,
): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  regions.forEach((region, index) => {
    context.fillStyle = index === activeGame ? "rgba(13, 110, 253, .22)" : "rgba(255, 255, 255, .12)";
    context.strokeStyle = index === activeGame ? "#47b7ff" : "#fff";
    context.lineWidth = Math.max(2, canvas.width / 300);
    context.fillRect(region.x, region.y, region.width, region.height);
    context.strokeRect(region.x, region.y, region.width, region.height);
    context.fillStyle = "#fff";
    context.font = `bold ${Math.max(14, canvas.width / 34)}px sans-serif`;
    context.fillText(`Game ${index + 1}`, region.x + 4, region.y - 5);
  });
}

export function PinDeckEditor({
  deck,
  rolls,
  onChange,
}: {
  deck: PinDeck;
  rolls: string[];
  onChange: (next: PinDeck) => void;
}) {
  const issue = deckIssue(deck, rolls);
  return (
    <div
      tabIndex={issue ? -1 : undefined}
      aria-label={issue ?? undefined}
      className={`bls-pinfall-frame ${issue ? "bls-pinfall-frame-issue" : ""}`}
    >
      <div className="bls-pinfall-frame-label">{rolls.join("") || "—"}</div>
      <div className="bls-pinfall-deck" role="group" aria-label={`Pin leave for frame ${rolls.join("")}`}>
        {PIN_POINTS.map(([x, y], index) => (
          <button
            key={index}
            type="button"
            className={`bls-pinfall-pin bls-pinfall-pin-${deck[index]}`}
            style={{ left: `${(x / 55) * 100}%`, top: `${(y / 50) * 100}%` }}
            aria-label={`Pin ${index + 1}: ${deck[index] === 2 ? "picked up on second ball" : deck[index] === 1 ? "left standing" : "down on first ball"}`}
            onClick={() => {
              const next = [...deck];
              next[index] = ((next[index] + 1) % 3) as PinState;
              onChange(next);
            }}
          >
            {index + 1}
          </button>
        ))}
      </div>
      {issue && <div className="bls-pinfall-frame-warning">{issue}</div>}
    </div>
  );
}
