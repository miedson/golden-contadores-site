import type { ModernSolutionCategory } from "./solution-data";

type SolutionCategoryId = ModernSolutionCategory["id"];

function IllustrationDefinitions({
  category,
}: {
  category: SolutionCategoryId;
}) {
  const prefix = `solution-${category}`;

  return (
    <defs>
      <linearGradient
        id={`${prefix}-blue`}
        x1="110"
        y1="52"
        x2="390"
        y2="330"
        gradientUnits="userSpaceOnUse"
      >
        <stop stopColor="#62768E" />
        <stop offset=".46" stopColor="#24476F" />
        <stop offset="1" stopColor="#041D42" />
      </linearGradient>
      <linearGradient
        id={`${prefix}-blue-side`}
        x1="250"
        y1="110"
        x2="390"
        y2="300"
        gradientUnits="userSpaceOnUse"
      >
        <stop stopColor="#173B65" />
        <stop offset="1" stopColor="#041D42" />
      </linearGradient>
      <linearGradient
        id={`${prefix}-gold`}
        x1="118"
        y1="80"
        x2="354"
        y2="300"
        gradientUnits="userSpaceOnUse"
      >
        <stop stopColor="#E7D2A3" />
        <stop offset=".54" stopColor="#C2A064" />
        <stop offset="1" stopColor="#A9844B" />
      </linearGradient>
      <linearGradient
        id={`${prefix}-paper`}
        x1="146"
        y1="66"
        x2="356"
        y2="314"
        gradientUnits="userSpaceOnUse"
      >
        <stop stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#F2F0EA" />
      </linearGradient>
      <filter
        id={`${prefix}-shadow`}
        x="-25%"
        y="-50%"
        width="150%"
        height="200%"
      >
        <feGaussianBlur stdDeviation="7" />
      </filter>
    </defs>
  );
}

function StartIllustration({ prefix }: { prefix: string }) {
  return (
    <>
      <ellipse
        cx="258"
        cy="325"
        rx="171"
        ry="20"
        fill="#041D42"
        opacity=".11"
        filter={`url(#${prefix}-shadow)`}
      />

      <g className="solution-art-piece solution-art-piece--foundation">
        <path d="m111 257 145-84 146 84-146 84-145-84Z" fill="#DCE1E4" />
        <path d="m111 257 145 84v36l-145-84v-36Z" fill="#24476F" />
        <path d="m256 341 146-84v36l-146 84v-36Z" fill="#041D42" />
        <path
          d="m111 257 145 84 146-84"
          fill="none"
          stroke="#8D9BA6"
          strokeWidth="2"
        />
      </g>

      <g className="solution-art-piece solution-art-piece--module-one">
        <path d="m150 205 106-61 107 61-107 61-106-61Z" fill="#F3E8CE" />
        <path d="m150 205 106 61v45l-106-61v-45Z" fill="#C5A36A" />
        <path d="m256 266 107-61v45l-107 61v-45Z" fill="#98733C" />
        <path
          d="m150 205 106 61 107-61"
          fill="none"
          stroke="#8D6B39"
          strokeWidth="2"
        />
        <path d="m184 207 70 40v28l-70-40v-28Z" fill="#FFF8E5" opacity=".92" />
      </g>

      <g className="solution-art-piece solution-art-piece--module-two">
        <path d="m184 153 72-42 73 42-73 42-72-42Z" fill="#AAB8C4" />
        <path d="m184 153 72 42v50l-72-42v-50Z" fill={`url(#${prefix}-blue)`} />
        <path
          d="m256 195 73-42v50l-73 42v-50Z"
          fill={`url(#${prefix}-blue-side)`}
        />
        <path
          d="m184 153 72 42 73-42"
          fill="none"
          stroke="#DDE5EB"
          strokeWidth="2"
        />
        <path
          d="m256 209 39-23"
          stroke="#D8BE8A"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>

      <g className="solution-art-piece solution-art-piece--module-three">
        <path d="m211 106 45-26 46 26-46 27-45-27Z" fill="#E7D2A3" />
        <path d="m211 106 45 27v38l-45-27v-38Z" fill="#A9844B" />
        <path d="m256 133 46-27v38l-46 27v-38Z" fill="#805E2F" />
      </g>

      <path
        d="M125 303h38m196-2h34"
        stroke="#A9844B"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".72"
      />
      <circle cx="174" cy="302" r="4" fill="#D8BE8A" />
      <circle cx="379" cy="300" r="4" fill="#D8BE8A" />
    </>
  );
}

function GrowIllustration({ prefix }: { prefix: string }) {
  return (
    <>
      <ellipse
        cx="257"
        cy="326"
        rx="174"
        ry="19"
        fill="#041D42"
        opacity=".1"
        filter={`url(#${prefix}-shadow)`}
      />
      <path d="m90 274 167-96 168 96-168 97L90 274Z" fill="#F0EEE8" />
      <path d="m117 276 140-80 140 80-140 81-140-81Z" fill="#E3E8EA" />

      <g className="solution-art-piece solution-art-piece--growth-one">
        <path d="m119 236 49-28 50 28-50 29-50-29Z" fill="#C6D0D8" />
        <path d="m119 236 49 29v63l-49-28v-64Z" fill="#52708D" />
        <path d="m168 265 50-29v64l-50 28v-63Z" fill="#24476F" />
        <path
          d="m119 236 49 29 50-29"
          fill="none"
          stroke="#EEF2F4"
          strokeWidth="2"
        />
      </g>
      <g className="solution-art-piece solution-art-piece--growth-two">
        <path d="m205 193 54-31 55 31-55 32-54-32Z" fill="#D8BE8A" />
        <path d="m205 193 54 32v74l-54-31v-75Z" fill="#A9844B" />
        <path d="m259 225 55-32v75l-55 31v-74Z" fill="#805E2F" />
        <path
          d="m205 193 54 32 55-32"
          fill="none"
          stroke="#FBF5E8"
          strokeWidth="2"
        />
      </g>
      <g className="solution-art-piece solution-art-piece--growth-three">
        <path d="m292 143 57-33 58 33-58 34-57-34Z" fill="#8EA0B0" />
        <path
          d="m292 143 57 34v122l-57-33V143Z"
          fill={`url(#${prefix}-blue)`}
        />
        <path
          d="m349 177 58-34v123l-58 33V177Z"
          fill={`url(#${prefix}-blue-side)`}
        />
        <path
          d="m292 143 57 34 58-34"
          fill="none"
          stroke="#DDE5EB"
          strokeWidth="2"
        />
        <path
          d="m349 200 31-18"
          stroke="#D8BE8A"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>

      <path
        className="solution-art-growth-line"
        d="m113 211 90-24 58-44 65-16 70-49"
        fill="none"
        stroke={`url(#${prefix}-gold)`}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="310"
        strokeDashoffset="310"
      />
      <path
        d="m377 78 23-2-4 22"
        fill="none"
        stroke="#A9844B"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="solution-art-growth-point"
        cx="326"
        cy="127"
        r="7"
        fill="#FFF8E5"
        stroke="#A9844B"
        strokeWidth="3"
      />
    </>
  );
}

function ManageIllustration({ prefix }: { prefix: string }) {
  return (
    <>
      <ellipse
        cx="257"
        cy="326"
        rx="172"
        ry="19"
        fill="#041D42"
        opacity=".1"
        filter={`url(#${prefix}-shadow)`}
      />

      <g className="solution-art-piece solution-art-piece--manage-foundation">
        <path d="m98 263 158-91 161 91-161 92-158-92Z" fill="#E9E7E0" />
        <path d="m127 262 129-74 132 74-132 76-129-76Z" fill="#DDE3E6" />
      </g>

      <path
        d="m125 246 101-58 101 58m-202 0v29m101-87v31m101 27v-29"
        fill="none"
        stroke="#A9844B"
        strokeOpacity=".52"
        strokeWidth="3"
        strokeLinecap="round"
      />

      <g className="solution-art-piece solution-art-piece--manage-left">
        <path d="m117 197 56-33 58 33-58 34-56-34Z" fill="#F5EAD0" />
        <path d="m117 197 56 34v59l-56-32v-61Z" fill="#C6A56A" />
        <path d="m173 231 58-34v61l-58 32v-59Z" fill="#98733C" />
        <path
          d="m139 198 34 20 33-19"
          fill="none"
          stroke="#FFF8E5"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>

      <g className="solution-art-piece solution-art-piece--manage-center">
        <path d="m199 153 65-38 66 38-66 38-65-38Z" fill="#B6C2CC" />
        <path d="m199 153 65 38v83l-65-37v-84Z" fill={`url(#${prefix}-blue)`} />
        <path
          d="m264 191 66-38v84l-66 37v-83Z"
          fill={`url(#${prefix}-blue-side)`}
        />
        <path
          d="m199 153 65 38 66-38"
          fill="none"
          stroke="#E3E9ED"
          strokeWidth="2"
        />
        <path
          d="m226 206 24 14m-24 2 24 14"
          stroke="#D8BE8A"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="m279 202 26-15m-26 31 26-15"
          stroke="#9EAEBB"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>

      <g className="solution-art-piece solution-art-piece--manage-right">
        <path d="m308 214 45-26 47 26-47 27-45-27Z" fill="#F6F4EF" />
        <path d="m308 214 45 27v39l-45-26v-40Z" fill="#7890A5" />
        <path d="m353 241 47-27v40l-47 26v-39Z" fill="#24476F" />
        <path
          d="m326 213 27 16 27-16"
          fill="none"
          stroke="#D8BE8A"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>

      <path
        d="m151 294 33 19m132-80 24-14"
        stroke="#A9844B"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".68"
      />
    </>
  );
}

function DocumentIllustration({ prefix }: { prefix: string }) {
  return (
    <>
      <ellipse
        cx="257"
        cy="326"
        rx="152"
        ry="18"
        fill="#041D42"
        opacity=".12"
        filter={`url(#${prefix}-shadow)`}
      />

      <g className="solution-art-piece solution-art-piece--document-back">
        <path
          d="m185 65 130 0 55 54v187H185V65Z"
          fill="#DDE2E5"
          stroke="#AAB6BF"
          strokeWidth="2"
        />
        <path
          d="M315 65v55h55"
          fill="#F6F7F7"
          stroke="#AAB6BF"
          strokeWidth="2"
        />
      </g>

      <g className="solution-art-piece solution-art-piece--document-front">
        <path
          d="m119 89 143 0 59 57v183H119V89Z"
          fill={`url(#${prefix}-paper)`}
          stroke="#71849A"
          strokeWidth="3"
        />
        <path
          d="M262 89v58h59"
          fill="#F0F2F3"
          stroke="#71849A"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M153 180h122M153 201h106M153 222h91"
          stroke="#B6C0C7"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M153 254h57"
          stroke="#D8BE8A"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M153 274h80"
          stroke="#D4D9DC"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="m149 136 13 13 24-27"
          fill="none"
          stroke="#A9844B"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      <g className="solution-art-piece solution-art-piece--document-seal">
        <path
          d="m326 241 23 11 5 26-18 19-26-3-13-22 8-25 21-6Z"
          fill="#F2E5C8"
        />
        <circle
          cx="325"
          cy="265"
          r="31"
          fill={`url(#${prefix}-gold)`}
          stroke="#8E6B39"
          strokeWidth="2"
        />
        <circle
          cx="325"
          cy="265"
          r="22"
          fill="#FFF8E5"
          stroke="#8E6B39"
          strokeWidth="2"
        />
        <path
          d="m313 265 8 8 16-18"
          fill="none"
          stroke="#041D42"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="34"
          strokeDashoffset="34"
          className="solution-art-seal-check"
        />
        <path
          d="m306 292-8 28 19-11 8 18 9-36m16 1 8 27-19-11-8 18"
          fill="#A9844B"
        />
      </g>
    </>
  );
}

export function SolutionIllustration({
  category,
}: {
  category: SolutionCategoryId;
}) {
  const prefix = `solution-${category}`;

  return (
    <svg
      className={`modern-solution-art modern-solution-art--${category}`}
      viewBox="0 0 520 380"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <IllustrationDefinitions category={category} />
      {category === "start" ? <StartIllustration prefix={prefix} /> : null}
      {category === "grow" ? <GrowIllustration prefix={prefix} /> : null}
      {category === "manage" ? <ManageIllustration prefix={prefix} /> : null}
      {category === "regularize" ? (
        <DocumentIllustration prefix={prefix} />
      ) : null}
    </svg>
  );
}
