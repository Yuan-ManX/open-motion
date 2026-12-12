import { createContext, useContext } from "react";

const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
export const studio = import.meta.env.VITE_EDITOR_URL || (local ? "http://localhost:4000/" : "");
export const repository = "https://github.com/Yuan-ManX/open-motion";
export const languages = { en: "English", zh: "简体中文", ja: "日本語", ko: "한국어", es: "Español" };
export type Language = keyof typeof languages;

const en = {
  title: ["Describe it.", "Direct every", "frame."],
  intro: "Create motion graphics with the OpenMotion AI agent. Fine-tune layers and keyframes on the canvas, then export to HTML or video.",
  open: "Open editor", explore: "Explore the studio", folds: "Folds", play: "Play", pause: "Pause",
  studio: "Inside the studio", lab: "Motion Lab", language: "Language",
  prompt: "Bring in the title, expand the rings and fade in the grain.",
  hint: "Scrub the timeline or toggle a layer to see how the scene is built.",
  layers: ["Title", "Rings", "Grain"], time: "Playhead", try: "Try a bounce animation in the editor",
  speed: "Speed", intensity: "Intensity", reset: "Reset", expand: "Expand", effects: ["Chromatic orbit", "Tidal field", "Solar flare", "Glass helix", "Afterimage", "Polar lights", "Warp drive", "Lunar lattice", "Spectral prism"],
  star: "Star on GitHub", outro: "Sketch a scene in words. Shape its rhythm on the timeline. Share it as video or bring it to life on the web with editable HTML.", prev: "Previous frame", next: "Next frame", full: "Fullscreen", exit: "Exit fullscreen",
  end: "Build with OpenMotion", github: "View project on GitHub", top: "Back to top",
};
const translations: Record<Language, typeof en> = {
  en,
  zh: {
    title: ["说出创意，", "让每一帧", "动起来。"],
    intro: "让 OpenMotion AI 助手把想法变成动态图形。在画布上精调图层与关键帧，导出 HTML 或视频。",
    open: "打开编辑器", explore: "探索工作室", folds: "花瓣数", play: "播放", pause: "暂停",
    studio: "动效工作室", lab: "动效实验室", language: "语言",
    prompt: "让标题入场，光环向外展开，再淡入颗粒纹理。",
    hint: "拖动时间轴，或切换图层可见性，拆解这段动画。", layers: ["标题", "光环", "颗粒"], time: "播放位置", try: "在编辑器中试试弹跳入场",
    speed: "速度", intensity: "强度", reset: "重置", expand: "放大", effects: ["幻彩轨道", "潮汐粒场", "日冕耀斑", "琉璃螺旋", "流光残影", "极光帷幕", "曲速星海", "月面经纬", "光谱棱镜"],
    star: "在 GitHub 上点星", outro: "用一句话勾勒场景，在时间轴上雕琢节奏。导出视频，或让作品以可编辑的 HTML 在网页上动起来。", prev: "上一帧", next: "下一帧", full: "全屏", exit: "退出全屏",
  end: "一起创造 OpenMotion", github: "在 GitHub 查看项目", top: "返回顶部",
  },
  ja: {
    title: ["言葉から、", "一コマずつ", "動きへ。"],
    intro: "OpenMotion の AI エージェントとモーショングラフィックスを制作。レイヤーやキーフレームを調整して、HTML や動画に書き出せます。",
    open: "エディターを開く", explore: "スタジオを見る", folds: "花びら", play: "再生", pause: "一時停止",
    studio: "スタジオ体験", lab: "モーションラボ", language: "言語",
    prompt: "タイトルを出し、光の輪を広げて、粒子を徐々に表示して。",
    hint: "タイムラインを動かしたり、レイヤーを切り替えたりして、構成を確認できます。", layers: ["タイトル", "光の輪", "粒子"], time: "再生位置", try: "エディターでバウンスを試す",
    speed: "速度", intensity: "強さ", reset: "リセット", expand: "拡大", effects: ["虹色の軌道", "潮の流れ", "太陽フレア", "ガラスの螺旋", "残像", "オーロラ", "ワープ航行", "月の格子", "光のプリズム"],
    star: "GitHub でスター", outro: "言葉でシーンを描き、タイムラインでリズムを整える。動画や編集可能な HTML で作品を届けよう。", prev: "前のフレーム", next: "次のフレーム", full: "全画面", exit: "全画面を終了",
  end: "OpenMotion でつくろう", github: "GitHub で見る", top: "トップへ",
  },
  ko: {
    title: ["말로 그려요.", "한 프레임씩", "다듬어요."],
    intro: "OpenMotion AI 에이전트와 함께 모션 그래픽을 만드세요. 캔버스에서 레이어와 키프레임을 조정하고 HTML이나 동영상으로 내보내세요.",
    open: "편집기 열기", explore: "스튜디오 둘러보기", folds: "꽃잎 수", play: "재생", pause: "일시 정지",
    studio: "스튜디오 체험", lab: "모션 실험실", language: "언어",
    prompt: "제목이 나타나고 빛의 고리가 퍼진 다음 입자를 서서히 보여 줘.",
    hint: "타임라인을 드래그하거나 레이어를 켜고 끄며 장면 구성을 확인하세요.", layers: ["제목", "빛의 고리", "입자"], time: "재생 위치", try: "편집기에서 바운스 효과 체험하기",
    speed: "속도", intensity: "강도", reset: "초기화", expand: "확대", effects: ["빛의 궤도", "조류 입자", "태양 플레어", "유리 나선", "잔상", "오로라", "워프 항해", "달의 격자", "빛의 프리즘"],
    star: "GitHub 스타 주기", outro: "말로 장면을 그리고 타임라인에서 리듬을 다듬으세요. 영상이나 편집 가능한 HTML로 작품을 공유하세요.", prev: "이전 프레임", next: "다음 프레임", full: "전체 화면", exit: "전체 화면 종료",
  end: "OpenMotion과 함께 만들어요", github: "GitHub에서 보기", top: "맨 위로",
  },
  es: {
    title: ["Descríbelo.", "Dirige cada", "fotograma."],
    intro: "Crea gráficos animados con el agente de IA de OpenMotion. Ajusta capas y fotogramas clave y exporta a HTML o vídeo.",
    open: "Abrir editor", explore: "Explorar el estudio", folds: "Pliegues", play: "Reproducir", pause: "Pausar",
    studio: "Dentro del estudio", lab: "Laboratorio de movimiento", language: "Idioma",
    prompt: "Haz aparecer el título, expande los anillos y añade el grano poco a poco.",
    hint: "Arrastra el cabezal o alterna las capas para explorar la composición.", layers: ["Título", "Anillos", "Grano"], time: "Posición", try: "Probar un rebote en el editor",
    speed: "Velocidad", intensity: "Intensidad", reset: "Restablecer", expand: "Ampliar", effects: ["Órbita cromática", "Marea de partículas", "Llamarada solar", "Hélice de cristal", "Estela de luz", "Aurora polar", "Salto estelar", "Red lunar", "Prisma espectral"],
    star: "Dar una estrella en GitHub", outro: "Describe una escena, afina su ritmo en la línea de tiempo y compártela como vídeo o HTML editable.", prev: "Fotograma anterior", next: "Fotograma siguiente", full: "Pantalla completa", exit: "Salir de pantalla completa",
  end: "Crea con OpenMotion", github: "Ver proyecto en GitHub", top: "Volver arriba",
  },
};
export const Locale = createContext<Language>("en");
export function useCopy() {
  return translations[useContext(Locale)];
}
