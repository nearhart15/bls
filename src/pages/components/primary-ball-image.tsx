import type {BallArtwork} from "./ball-catalog";
import "../../sass/primary-ball.scss";

export default function PrimaryBallImage({artwork}: {artwork: BallArtwork}) {
    return <div className="primary-ball-artwork">
        <img src={artwork.src} alt={artwork.name + " bowling ball"} style={{transform: `scale(${artwork.zoom})`}}/>
    </div>;
}
