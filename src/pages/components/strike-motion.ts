// Short approach in the pin rack's viewBox, seen from behind the bowler.
function pose(t: number) {
    const a = Math.min(t, 1);
    const f = t - a;
    const h = Math.min(1, Math.max(0, (a - .38) / .42));
    // Integrated smoothstep: drift right, then bend left into the 1-3 pocket.
    const bend = .42 * h ** 3 * (1 - .5 * h) + Math.max(0, a - .8);
    return {
        x: 207 + 30*a - 100*bend - 36*f,
        y: 306 - 120*a - 140*f,
        scale: 1.55 - .55*a - .6*f,
        grip: .65 + .35*h*h*(3-2*h)
    };
}

// Integrate ds / radius once so scroll speed and direction never affect spin.
const steps = 160;
const angles = [0];
for (let i=1; i<=2*steps; i++) {
    const a = pose((i-1)/steps), b = pose(i/steps);
    const distance = Math.hypot(b.x-a.x, b.y-a.y);
    angles.push(angles[i-1] + distance * (a.grip+b.grip) / (48*(a.scale+b.scale)));
}

export function strikeMotion(t: number) {
    const index = t*steps;
    const i = Math.min(2*steps-1, Math.floor(index));
    const turn = angles[i] + (angles[i+1]-angles[i])*(index-i);
    return {...pose(t), turn};
}

export function rackMotion(progress: number) {
    return strikeMotion(Math.min(1,progress/.31) + Math.max(0,Math.min(1,(progress-.31)/.4)));
}
