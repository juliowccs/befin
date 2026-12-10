import { cn } from "@/lib/utils";

export type BefinMascotPose =
  | "envelope"
  | "peeking"
  | "coin-stack"
  | "sprout"
  | "detective"
  | "sleeping";

export type BefinMascotMood = "calm" | "celebrating" | "curious" | "resting";
export type BefinMascotSize = "xs" | "sm" | "md" | "lg" | "xl";

export interface BefinMascotProps {
  pose?: BefinMascotPose;
  mood?: BefinMascotMood;
  size?: BefinMascotSize;
  animated?: boolean;
  decorative?: boolean;
  label?: string;
  className?: string;
}

const SQUARE_SIZE_CLASSES: Record<BefinMascotSize, string> = {
  xs: "h-12 w-12",
  sm: "h-16 w-16",
  md: "h-24 w-24",
  lg: "h-32 w-32",
  xl: "h-40 w-40",
};

const PEEKING_SIZE_CLASSES: Record<BefinMascotSize, string> = {
  xs: "h-8 w-14",
  sm: "h-11 w-20",
  md: "h-14 w-[104px]",
  lg: "h-20 w-36",
  xl: "h-24 w-44",
};

const MOOD_ENVELOPE_PALETTE: Record<
  BefinMascotMood,
  { lining: string; foldShadow: string }
> = {
  calm: { lining: "#EFEBF9", foldShadow: "#D8CFF3" },
  celebrating: { lining: "#DDF3E4", foldShadow: "#B7E4C7" },
  curious: { lining: "#FEF3C7", foldShadow: "#FDE68A" },
  resting: { lining: "#E6E0F8", foldShadow: "#C7C2EC" },
};

const INK = "#2E294E";
const FUR_CREAM = "#FFFDF9";
const FUR_TERRACOTTA = "#D97757";
const EAR_INNER = "#E9A087";
const NOSE_COLOR = "#C86446";
const PAPER_WHITE = "#FFFFFF";
const LAVENDER_SOFT = "#EFEBF9";
const LAVENDER_MID = "#D8CFF3";
const LAVENDER_ACCENT = "#9D8DF1";
const LAVENDER_TAG = "#E6E0F8";
const SAGE_SOFT = "#DDF3E4";
const SAGE_MID = "#B7E4C7";
const SAGE_DARK = "#1E6B3B";
const AMBER_SOFT = "#FEF3C7";
const AMBER_TEXT = "#92400E";

function CatHead({
  mood,
  transform,
}: {
  mood: BefinMascotMood;
  transform?: string;
}) {
  return (
    <g transform={transform}>
      {/* Orelha esquerda */}
      <path
        d="M74 62 C70 48 70 38 74 35 C78 33 86 41 92 49 Z"
        fill={FUR_TERRACOTTA}
        stroke={INK}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M76 57 C74 49 74 43 76 41 C79 41 83 45 86 50 Z"
        fill={EAR_INNER}
      />

      {/* Orelha direita */}
      <path
        d="M112 49 C117 40 123 33 127 34 C131 36 130 48 126 61 Z"
        fill={FUR_TERRACOTTA}
        stroke={INK}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M116 50 C119 45 123 41 125 41 C126 43 125 49 123 56 Z"
        fill={EAR_INNER}
      />

      {/* Cabeça 3/4 voltada levemente para a direita */}
      <path
        d="M74 62 C72 78 79 92 100 94 C120 96 130 82 128 65 C127 52 117 46 102 46 C87 46 76 52 74 62 Z"
        fill={FUR_CREAM}
      />

      {/* Manchas terracota na testa formando "V" branco até o focinho */}
      <path
        d="M74 62 C76 51 86 46 101 46 C100 54 96 63 89 67 C82 70 76 69 74 65 Z"
        fill={FUR_TERRACOTTA}
      />
      <path
        d="M107 46 C119 47 127 54 128 65 C124 69 117 69 112 65 C107 60 106 52 107 46 Z"
        fill={FUR_TERRACOTTA}
      />

      {/* Contorno da cabeça */}
      <path
        d="M74 62 C72 78 79 92 100 94 C120 96 130 82 128 65 C127 52 117 46 102 46 C87 46 76 52 74 62 Z"
        stroke={INK}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Expressão facial por mood */}
      {mood === "calm" && (
        <g>
          <path
            d="M84 68 C86 64 91 64 94 68"
            stroke={INK}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M111 67 C113 63 118 63 121 67"
            stroke={INK}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>
      )}

      {mood === "celebrating" && (
        <g>
          <ellipse cx="83" cy="76" rx="5" ry="3" fill="#F9C6C9" opacity="0.6" />
          <ellipse cx="121" cy="75" rx="5" ry="3" fill="#F9C6C9" opacity="0.6" />
          <path
            d="M83 69 C86 62 92 62 95 69"
            stroke={INK}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M110 68 C113 61 119 61 122 68"
            stroke={INK}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>
      )}

      {mood === "curious" && (
        <g>
          <circle cx="89" cy="67" r="3.6" fill={INK} />
          <circle cx="87.8" cy="65.7" r="1.2" fill={PAPER_WHITE} />
          <circle cx="115.5" cy="66" r="3.6" fill={INK} />
          <circle cx="114.3" cy="64.7" r="1.2" fill={PAPER_WHITE} />
          <path
            d="M84 59 C87 57.5 91 57.5 93 59"
            stroke={INK}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      )}

      {mood === "resting" && (
        <g>
          <path
            d="M84 67 C87 70 91 70 94 67"
            stroke={INK}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M111 66 C114 69 118 69 121 66"
            stroke={INK}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Focinho e boquinha */}
      <path
        d="M100 73 L106 73 L103 76.5 Z"
        fill={NOSE_COLOR}
        stroke={INK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {mood === "curious" ? (
        <path
          d="M103 77 L103 80 C101 82 98 81.5 97 79.5"
          stroke={INK}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M96.5 80 C99 82.5 102 81.5 103 78.5 C104 81.5 107.5 82.5 110 80"
          stroke={INK}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
}

function MoodAccent({
  mood,
  animated,
  offsetX = 0,
  offsetY = 0,
}: {
  mood: BefinMascotMood;
  animated: boolean;
  offsetX?: number;
  offsetY?: number;
}) {
  if (mood === "calm") return null;

  return (
    <g
      transform={
        offsetX || offsetY ? `translate(${offsetX}, ${offsetY})` : undefined
      }
      className={animated ? "mascot-float" : undefined}
    >
      {mood === "celebrating" && (
        <>
          <path
            d="M47 47 C47 40 52 35 59 35 C59 42 54 47 47 47 Z"
            fill={SAGE_DARK}
            opacity="0.85"
          />
          <path
            d="M150 40 L152 45 L157 47 L152 49 L150 54 L148 49 L143 47 L148 45 Z"
            fill={LAVENDER_ACCENT}
          />
          <circle cx="141" cy="31" r="2.2" fill={SAGE_DARK} opacity="0.7" />
        </>
      )}

      {mood === "curious" && (
        <>
          <path
            d="M145 39 C145 34.5 151.5 34 152 38.5 C152.3 41.5 148.5 42.5 148.5 45.5"
            stroke={AMBER_TEXT}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="148.5" cy="50" r="1.6" fill={AMBER_TEXT} />
        </>
      )}

      {mood === "resting" && (
        <>
          <path
            d="M142 40 H150 L142 48 H150"
            stroke={LAVENDER_ACCENT}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M154 31 H160 L154 37 H160"
            stroke={LAVENDER_ACCENT}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.8"
          />
        </>
      )}
    </g>
  );
}

function EnvelopePose({
  mood,
  animated,
}: {
  mood: BefinMascotMood;
  animated: boolean;
}) {
  const palette = MOOD_ENVELOPE_PALETTE[mood];

  return (
    <>
      {/* 1. Aba traseira aberta do envelope */}
      <path
        d="M28 92 L92 31 C96.5 26.8 103.5 26.8 108 31 L172 92 Z"
        fill={PAPER_WHITE}
        stroke={INK}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 2. Fundo interno colorido do envelope */}
      <rect x="28" y="92" width="144" height="80" fill={palette.lining} />
      <path
        d="M28 92 L100 144 L172 92 L172 104 L100 156 L28 104 Z"
        fill={palette.foldShadow}
        opacity="0.7"
      />

      {/* 3. Gato */}
      <g className={animated ? "mascot-breathe" : undefined}>
        <path
          d="M72 146 C71 124 75 100 80 86 L116 86 C122 104 136 118 144 138 L146 150 L72 150 Z"
          fill={FUR_CREAM}
        />
        <path
          d="M113 94 C119 107 132 119 141 136 L142 142 C132 145 123 137 120 124 C116 113 111 103 110 94 Z"
          fill={FUR_TERRACOTTA}
        />
        <path
          d="M72 145 C71 124 75 102 80 88 M115 88 C122 106 136 120 144 137"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <CatHead mood={mood} />
      </g>

      <MoodAccent mood={mood} animated={animated} />

      {/* 4. Dobras frontais do envelope */}
      <path
        d="M28 92 L88 134 L28 172 Z"
        fill={PAPER_WHITE}
        stroke={INK}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M172 92 L112 134 L172 172 Z"
        fill={PAPER_WHITE}
        stroke={INK}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M28 172 L91 132 C96.5 129 103.5 129 109 132 L172 172 Z"
        fill={PAPER_WHITE}
        stroke={INK}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M36 169 L88 134 L91 137 L45 169 Z"
        fill={palette.foldShadow}
        opacity="0.65"
      />
      <path
        d="M164 169 L112 134 L109 137 L155 169 Z"
        fill={palette.foldShadow}
        opacity="0.65"
      />

      {/* 5. Duas patinhas fechadas apoiadas sobre a borda frontal */}
      <g className={animated ? "mascot-breathe" : undefined}>
        <ellipse
          cx="80"
          cy="149"
          rx="10"
          ry="4"
          fill={palette.foldShadow}
          opacity="0.8"
        />
        <ellipse
          cx="111"
          cy="149"
          rx="10"
          ry="4"
          fill={palette.foldShadow}
          opacity="0.8"
        />
        <path
          d="M71 128 C71 121 86 121 88 128 C90 136 88 148 80 148 C72 148 70 137 71 128 Z"
          fill={FUR_CREAM}
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M77 142 L77 146.5 M82.5 142 L82.5 146.5"
          stroke={INK}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M102 128 C104 121 119 121 119 128 C120 137 118 148 110.5 148 C102.5 148 100.5 136 102 128 Z"
          fill={FUR_CREAM}
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M108 142 L108 146.5 M113.5 142 L113.5 146.5"
          stroke={INK}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    </>
  );
}

function PeekingPose({
  mood,
  animated,
}: {
  mood: BefinMascotMood;
  animated: boolean;
}) {
  return (
    <>
      {/* Sombra sutil sob as patinhas apoiadas na borda */}
      <ellipse cx="64" cy="104" rx="14" ry="4.5" fill={LAVENDER_MID} opacity="0.85" />
      <ellipse cx="136" cy="104" rx="14" ry="4.5" fill={LAVENDER_MID} opacity="0.85" />

      <g className={animated ? "mascot-breathe" : undefined}>
        {/* Pescoço discreto atrás da borda */}
        <path
          d="M77 104 C77 95 79 86 84 82 L117 82 C122 87 124 95 124 104 Z"
          fill={FUR_CREAM}
        />
        <path
          d="M77 104 C77 95 79 87 83 83 M120 84 C123 89 124 96 124 104"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Cabeça erguida espiando */}
        <CatHead mood={mood} transform="translate(0, -10)" />
      </g>

      <MoodAccent mood={mood} animated={animated} offsetX={4} offsetY={-16} />

      {/* Patinhas apoiadas na borda inferior */}
      <path
        d="M52 103 C52 94 57 90 64 90 C71 90 75 94 75 103 C70 105 57 105 52 103 Z"
        fill={FUR_CREAM}
        stroke={INK}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M59.5 99 L59.5 104 M67 99 L67 104"
        stroke={INK}
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      <path
        d="M125 103 C125 94 129 90 136 90 C143 90 148 94 148 103 C143 105 130 105 125 103 Z"
        fill={FUR_CREAM}
        stroke={INK}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M133 99 L133 104 M140.5 99 L140.5 104"
        stroke={INK}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  );
}

function CoinStackPose({
  mood,
  animated,
}: {
  mood: BefinMascotMood;
  animated: boolean;
}) {
  return (
    <>
      {/* Sombra suave no chão */}
      <ellipse cx="102" cy="172" rx="64" ry="8" fill={LAVENDER_SOFT} />

      {/* Rabinho curvado à esquerda */}
      <g className={animated ? "mascot-tail" : undefined}>
        <path
          d="M68 158 C50 158 40 147 42 135 C44 125 54 123 56 131 C57 137 52 142 56 147 C60 151 66 151 70 150"
          fill="none"
          stroke={INK}
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M68 158 C50 158 40 147 42 135 C44 125 54 123 56 131 C57 137 52 142 56 147 C60 151 66 151 70 150"
          fill="none"
          stroke={FUR_TERRACOTTA}
          strokeWidth="7.6"
          strokeLinecap="round"
        />
      </g>

      {/* Pilha de 3 moedas à direita */}
      <g>
        {/* Moeda base */}
        <path
          d="M126 156 V167 C126 171 137 174 150 174 C163 174 174 171 174 167 V156 Z"
          fill={LAVENDER_TAG}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <ellipse
          cx="150"
          cy="156"
          rx="24"
          ry="7.5"
          fill={LAVENDER_SOFT}
          stroke={INK}
          strokeWidth="3"
        />

        {/* Moeda do meio */}
        <path
          d="M126 143 V153 C126 157 137 160 150 160 C163 160 174 157 174 153 V143 Z"
          fill={LAVENDER_SOFT}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <ellipse
          cx="150"
          cy="143"
          rx="24"
          ry="7.5"
          fill={PAPER_WHITE}
          stroke={INK}
          strokeWidth="3"
        />

        {/* Moeda superior */}
        <path
          d="M126 130 V140 C126 144 137 147 150 147 C163 147 174 144 174 140 V130 Z"
          fill={AMBER_SOFT}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <ellipse
          cx="150"
          cy="130"
          rx="24"
          ry="7.5"
          fill={PAPER_WHITE}
          stroke={INK}
          strokeWidth="3"
        />
        <ellipse cx="150" cy="130" rx="14" ry="3.8" fill={LAVENDER_ACCENT} opacity="0.45" />
      </g>

      {/* Corpo sentado */}
      <g className={animated ? "mascot-breathe" : undefined}>
        <path
          d="M66 168 C61 148 64 114 75 94 L106 94 C114 112 117 144 114 168 C100 172 78 172 66 168 Z"
          fill={FUR_CREAM}
        />
        {/* Mancha terracota nas costas/ombro esquerdo */}
        <path
          d="M66 145 C63 128 67 109 75 96 L84 96 C80 112 79 131 82 148 C76 151 69 150 66 145 Z"
          fill={FUR_TERRACOTTA}
        />
        <path
          d="M66 168 C61 148 64 114 75 94 L106 94 C114 112 117 144 114 168 C100 172 78 172 66 168 Z"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Pata esquerda apoiada no chão */}
        <path
          d="M73 169 C72 162 77 158 84 159 C89 160 91 164 90 170 C84 171 78 171 73 169 Z"
          fill={FUR_CREAM}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* Pata direita tocando o topo da pilha de moedas */}
        <path
          d="M104 118 C115 119 126 122 135 127 C139 129 138 135 132 135 C122 134 112 131 103 128"
          fill={FUR_CREAM}
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <CatHead mood={mood} transform="translate(-8, 4)" />
      </g>

      <MoodAccent mood={mood} animated={animated} offsetX={-6} offsetY={2} />
    </>
  );
}

function SproutPose({
  mood,
  animated,
}: {
  mood: BefinMascotMood;
  animated: boolean;
}) {
  return (
    <>
      {/* Sombra verde-sálvia suave */}
      <ellipse cx="100" cy="172" rx="64" ry="8" fill={SAGE_SOFT} />

      {/* Rabinho suave à direita */}
      <path
        d="M126 160 C144 160 156 150 154 138 C152 128 143 127 141 134 C140 140 146 144 141 149 C137 152 130 152 125 151"
        fill="none"
        stroke={INK}
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d="M126 160 C144 160 156 150 154 138 C152 128 143 127 141 134 C140 140 146 144 141 149 C137 152 130 152 125 151"
        fill="none"
        stroke={FUR_TERRACOTTA}
        strokeWidth="7.6"
        strokeLinecap="round"
      />

      {/* Vasinho / cofrinho com broto à esquerda */}
      <g>
        {/* Haste e folhas do broto */}
        <path
          d="M48 140 C48 124 48 116 48 106"
          stroke={SAGE_DARK}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M48 120 C35 120 27 112 28 101 C39 100 47 108 48 120 Z"
          fill={SAGE_MID}
          stroke={INK}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M48 112 C49 99 58 91 69 92 C69 103 60 112 48 112 Z"
          fill={SAGE_DARK}
          stroke={INK}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <circle cx="48" cy="90" r="3" fill={LAVENDER_ACCENT} />

        {/* Vaso editorial */}
        <path
          d="M32 140 H64 L60 168 C59 170.5 57 172 54 172 H42 C39 172 37 170.5 36 168 Z"
          fill={PAPER_WHITE}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <rect
          x="29"
          y="136"
          width="38"
          height="7"
          rx="3.5"
          fill={LAVENDER_SOFT}
          stroke={INK}
          strokeWidth="3"
        />
      </g>

      {/* Gato sentado admirando o broto */}
      <g className={animated ? "mascot-breathe" : undefined}>
        <path
          d="M84 168 C82 142 86 112 94 94 L125 94 C135 112 138 146 132 168 C118 172 96 172 84 168 Z"
          fill={FUR_CREAM}
        />
        <path
          d="M118 96 C128 112 134 134 131 154 C123 155 117 148 116 136 C115 122 112 108 110 96 Z"
          fill={FUR_TERRACOTTA}
        />
        <path
          d="M84 168 C82 142 86 112 94 94 L125 94 C135 112 138 146 132 168 C118 172 96 172 84 168 Z"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Patinha dianteira apoiada */}
        <path
          d="M84 169 C83 162 88 158 94 159 C99 160 101 164 100 170 C94 171 88 171 84 169 Z"
          fill={FUR_CREAM}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />

        <CatHead mood={mood} transform="translate(8, 4)" />
      </g>

      <MoodAccent mood={mood} animated={animated} offsetX={8} offsetY={2} />
    </>
  );
}

function DetectivePose({
  mood,
  animated,
}: {
  mood: BefinMascotMood;
  animated: boolean;
}) {
  return (
    <>
      {/* Sombra âmbar suave */}
      <ellipse cx="102" cy="172" rx="64" ry="8" fill={AMBER_SOFT} />

      {/* Rabinho atento curvado à esquerda */}
      <g className={animated ? "mascot-tail" : undefined}>
        <path
          d="M66 158 C46 156 38 140 43 125 C46 115 55 116 55 124 C55 130 50 137 54 143 C58 149 64 150 69 149"
          fill="none"
          stroke={INK}
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M66 158 C46 156 38 140 43 125 C46 115 55 116 55 124 C55 130 50 137 54 143 C58 149 64 150 69 149"
          fill="none"
          stroke={FUR_TERRACOTTA}
          strokeWidth="7.6"
          strokeLinecap="round"
        />
      </g>

      {/* Gato */}
      <g className={animated ? "mascot-breathe" : undefined}>
        <path
          d="M66 167 C62 146 66 114 76 94 L109 94 C118 114 120 146 115 167 C102 171 78 171 66 167 Z"
          fill={FUR_CREAM}
        />
        <path
          d="M66 146 C64 128 68 109 76 96 L86 96 C81 114 80 133 83 149 C77 152 69 151 66 146 Z"
          fill={FUR_TERRACOTTA}
        />
        <path
          d="M66 167 C62 146 66 114 76 94 L109 94 C118 114 120 146 115 167 C102 171 78 171 66 167 Z"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Pata esquerda apoiada */}
        <path
          d="M73 169 C72 162 77 158 84 159 C89 160 91 164 90 170 C84 171 78 171 73 169 Z"
          fill={FUR_CREAM}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />

        <CatHead mood={mood} transform="translate(-5, 3)" />

        {/* Lupa editorial segurada pela patinha direita */}
        <g>
          {/* Cabo da lupa conectado radialmente ao aro */}
          <path
            d="M133.5 124.5 L117 141"
            stroke={INK}
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M133.5 124.5 L117 141"
            stroke={FUR_TERRACOTTA}
            strokeWidth="5"
            strokeLinecap="round"
          />

          {/* Aro e lente */}
          <circle
            cx="146"
            cy="112"
            r="18"
            fill={AMBER_SOFT}
            fillOpacity="0.65"
            stroke={INK}
            strokeWidth="3.4"
          />
          <circle
            cx="146"
            cy="112"
            r="13"
            fill={PAPER_WHITE}
            fillOpacity="0.6"
          />
          {/* Reflexo curvo na lente */}
          <path
            d="M137 107 C138 102 142.5 99.5 148 99.5"
            stroke={PAPER_WHITE}
            strokeWidth="2.8"
            strokeLinecap="round"
          />

          {/* Patinha segurando o cabo */}
          <path
            d="M104 126 C113 128 121 132 126 138 C128.5 141.5 125.5 146.5 120.5 145.5 C113 144 106 138 102 133"
            fill={FUR_CREAM}
            stroke={INK}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>

      <MoodAccent mood={mood} animated={animated} offsetX={-10} offsetY={-2} />
    </>
  );
}

function SleepingPose({ animated }: { animated: boolean }) {
  return (
    <>
      {/* Almofada/tapete oval lavanda */}
      <ellipse
        cx="100"
        cy="154"
        rx="74"
        ry="20"
        fill={LAVENDER_SOFT}
        stroke={LAVENDER_MID}
        strokeWidth="2.5"
      />

      {/* Gato enroladinho sereno */}
      <g className={animated ? "mascot-breathe" : undefined}>
        {/* Corpo curvado */}
        <path
          d="M52 146 C48 114 78 96 112 100 C142 104 156 124 152 146 C148 160 124 166 96 165 C68 164 54 158 52 146 Z"
          fill={FUR_CREAM}
        />
        {/* Manchas terracota nas costas enroladas */}
        <path
          d="M90 100 C122 98 148 114 151 136 C138 140 122 135 112 122 C104 112 96 105 90 100 Z"
          fill={FUR_TERRACOTTA}
        />
        <path
          d="M52 146 C48 114 78 96 112 100 C142 104 156 124 152 146 C148 160 124 166 96 165 C68 164 54 158 52 146 Z"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Rabinho envolvendo a base */}
        <path
          d="M148 146 C158 152 154 164 134 165 C118 166 108 162 106 158"
          fill="none"
          stroke={INK}
          strokeWidth="13"
          strokeLinecap="round"
        />
        <path
          d="M148 146 C158 152 154 164 134 165 C118 166 108 162 106 158"
          fill="none"
          stroke={FUR_TERRACOTTA}
          strokeWidth="7"
          strokeLinecap="round"
        />

        {/* Cabeça repousando sobre as patinhas */}
        <CatHead mood="resting" transform="translate(-26, 56)" />

        {/* Patinha dianteira apoiada sob o queixo */}
        <path
          d="M78 154 C77 148 82 145 88 146 C93 147 95 151 94 156 C88 157 82 157 78 154 Z"
          fill={FUR_CREAM}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </g>

      {/* "z z" flutuando acima */}
      <MoodAccent mood="resting" animated={animated} offsetX={-12} offsetY={34} />
    </>
  );
}

/**
 * Editorial SVG mascot of the Befin cat across 6 poses and 4 moods.
 * Pure declarative SVG compatible with Server and Client Components.
 */
export function BefinMascot({
  pose = "envelope",
  mood = "calm",
  size = "md",
  animated = true,
  decorative = true,
  label,
  className,
}: BefinMascotProps) {
  const isPeeking = pose === "peeking";
  const viewBox = isPeeking ? "0 0 200 112" : "0 0 200 200";
  const sizeClass = isPeeking
    ? PEEKING_SIZE_CLASSES[size]
    : SQUARE_SIZE_CLASSES[size];

  const a11yProps = decorative
    ? { "aria-hidden": true as const }
    : {
        role: "img" as const,
        "aria-label": label ?? "Mascote gato do befin",
      };

  return (
    <svg
      viewBox={viewBox}
      fill="none"
      focusable="false"
      className={cn(
        "inline-block shrink-0 select-none overflow-visible",
        sizeClass,
        className
      )}
      {...a11yProps}
    >
      {pose === "envelope" && <EnvelopePose mood={mood} animated={animated} />}
      {pose === "peeking" && <PeekingPose mood={mood} animated={animated} />}
      {pose === "coin-stack" && (
        <CoinStackPose mood={mood} animated={animated} />
      )}
      {pose === "sprout" && <SproutPose mood={mood} animated={animated} />}
      {pose === "detective" && (
        <DetectivePose mood={mood} animated={animated} />
      )}
      {pose === "sleeping" && <SleepingPose animated={animated} />}
    </svg>
  );
}
