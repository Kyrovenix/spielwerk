// Wabbelball: every physical constant in one place.
//
// The values are reference data taken from Blobby Volley 2 (GPL, github.com/danielknobe/blobbyvolley2:
// src/GameConstants.h, src/PhysicWorld.cpp, src/GameLogic.cpp, data/config.xml), so the ball and the
// figures move with the same numbers as in the original. The code that uses them is our own.
// Units: pixels and simulation steps (dt = 1 step). y grows downwards, the field is 800 × 600.
// Deliberate differences to the original are listed in docs/wabbelball.md (Physik).

export const PHYSICS_VERSION = 1;

// The original runs its game logic at 75 steps per second (config.xml: gamefps = 75).
export const TICK_RATE = 75;
export const DT = 1 / TICK_RATE;

// field
export const FIELD_W = 800;
export const FIELD_H = 600;
export const GROUND_Y = 500; // the sand: the ball bounces at y + radius = 500

// figures: two circles on top of each other, the position is the centre of the figure
export const BLOB_H = 89;
export const BLOB_GROUND_Y = GROUND_Y - BLOB_H / 2; // 455.5, centre of a standing figure
export const BLOB_UPPER_OFF = 19; // upper circle centre = y - 19
export const BLOB_UPPER_R = 25;
export const BLOB_LOWER_OFF = 13; // lower circle centre = y + 13
export const BLOB_LOWER_R = 33;
export const BLOB_SPEED = 4.5; // px per step, set directly from the input (no acceleration)
export const BLOB_JUMP_V = -15.1; // vertical speed at take-off
export const BLOB_APEX_Y = 206.375; // highest centre position with the jump key held (measured in the original)
export const BLOB_MAX_JUMP = BLOB_GROUND_Y - BLOB_APEX_Y; // 249.125
export const BLOB_GRAVITY = (BLOB_JUMP_V * BLOB_JUMP_V) / BLOB_MAX_JUMP; // ≈ 0.91524
export const BLOB_JUMP_BUFFER = BLOB_GRAVITY / 2; // gravity is halved while the jump key is held
export const BLOB_LAND_FX_V = 3.5; // landing faster than this squashes the figure (visual only)
export const BLOB_START_X = [200, 600];
export const BLOB_MIN_X = [0, 440]; // left figure: wall at 0, right figure: net side 400 + 7 + 33
export const BLOB_MAX_X = [360, 800]; // left figure: 400 - 7 - 33, right figure: wall at 800

// ball
export const BALL_R = 31.5;
export const BALL_GRAVITY = 0.287;
export const BALL_HIT_SPEED = Math.sqrt(0.75 * FIELD_W * BALL_GRAVITY); // ≈ 13.12, speed after every figure contact
export const BALL_SERVE_Y = 269 + BALL_R; // 300.5
export const BALL_SERVE_X = [200, 600];
export const BALL_GROUND_DAMP = 0.95; // both components, every bounce on the sand
export const BALL_DEAD_DAMP = 0.6; // extra damping of a dead ball (after a fault and on each dead bounce)
export const BALL_SPIN = 0.1; // rotation per step of a hanging ball, scaled with the speed in flight (visual)
// Safety limit, never reached in play (the fastest ball is about 20 px per step). Below the smallest
// collider diameter (net top 77 px, figure circles ≥ 113 px), so no step can jump over a collider.
export const BALL_MAX_STEP = 34;

// net: a vertical bar of radius 7 at x = 400 below a round top at y = 284
export const NET_X = FIELD_W / 2;
export const NET_R = 7;
export const NET_TOP_Y = 284;
export const NET_PERP_KEEP = 0.7; // kinetic energy kept across the contact normal on the net top
export const NET_PARA_KEEP = 0.9; // kinetic energy kept along the surface

// game logic
export const SQUISH_TICKS = 11; // after a counted contact the same side can not count another one for 11 steps
export const SERVE_READY_VY = 1.5; // next serve: dead ball nearly at rest …
export const SERVE_READY_Y = 430; // … and low

// input bits
export const IN_LEFT = 1;
export const IN_RIGHT = 2;
export const IN_UP = 4;
export const IN_MASK = 7;
