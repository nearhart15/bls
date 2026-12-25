// Manufacturer product photography, distributed with the product information.
export const bowlingBalls = [
    {name: "Storm Ion Max", file: "storm-ion-max.jpg", zoom: 1.25, aliases: ["Ion Max"]},
    {name: "Storm Ion Pro", file: "storm-ion-pro.jpg", zoom: 1.25, aliases: ["Ion Pro"]},
    {name: "Storm Phaze II", file: "storm-phaze-ii.jpg", zoom: 1.25, aliases: ["Phaze II", "Phaze 2", "Storm Phaze 2"]},
    {name: "Hammer Black Widow 3.0", file: "hammer-black-widow-3.jpg", zoom: 1.02, aliases: ["Black Widow 3.0", "Black Widow 3", "Hammer Black Widow 3"]},
    {name: "Storm Absolute Power", file: "storm-absolute-power.jpg", zoom: 1.25, aliases: ["Absolute Power"]},
    {name: "Storm !Q Tour 78/U", file: "storm-iq-tour-78u.jpg", zoom: 1.25, aliases: ["IQ Tour 78U", "Storm IQ Tour 78U", "!Q Tour 78/U", "IQ Tour 78/U"]},
] as const;

export function ballKey(name: string) {
    return name.toLowerCase().replace(/[\s!./_-]+/g, "");
}

export function catalogBall(name: string) {
    const key = ballKey(name);
    return bowlingBalls.find(ball => [ball.name, ...ball.aliases].some(alias => ballKey(alias) === key));
}

export interface BallArtwork {
    name: string;
    src: string;
    zoom: number;
    custom: boolean;
}
