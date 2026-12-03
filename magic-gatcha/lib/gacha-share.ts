import { getPack, type GachaResult } from '@/lib/gacha'
import { proxiedImageUrl } from '@/lib/image-proxy'
import { nftImageVariantUrl } from '@/lib/nft-image'

const CARD_WIDTH = 1200
const CARD_HEIGHT = 675
const BRAND_GOLD = '#ffc919'
const BRAND_IVORY = '#f3efcd'
const LEFT_COLUMN_X = 62
const NAME_BASELINE_Y = 238
const NAME_MAX_WIDTH = 555
const NAME_MAX_FONT_SIZE = 58
const NAME_MIN_FONT_SIZE = 44
const COLLECTION_FONT_SIZE = 27
const COLLECTION_LINE_HEIGHT = 32
const PACK_MAX_HEIGHT = 270
const PACK_BOTTOM_Y = 600
const TIER_X = 260
const TIER_MAX_WIDTH = 390

export interface WinShareCardOptions {
  packImage?: string
}

export function shareCardLowerLayout(
  nameLineCount: number,
  nameLineHeight: number,
  collectionLineCount = 1,
  hasCollection = true,
): {
  lastNameBaseline: number
  collectionY: number
  packY: number
  packHeight: number
  tierY: number
} {
  const lastNameBaseline =
    NAME_BASELINE_Y + (Math.max(1, nameLineCount) - 1) * nameLineHeight
  const collectionY = Math.max(280, lastNameBaseline + 42)
  const packY = hasCollection
    ? collectionY + 50 + (Math.max(1, collectionLineCount) - 1) * COLLECTION_LINE_HEIGHT
    : collectionY
  const packHeight = Math.min(PACK_MAX_HEIGHT, PACK_BOTTOM_Y - packY)
  const tierY = Math.round(packY + packHeight / 2 + 17)

  return { lastNameBaseline, collectionY, packY, packHeight, tierY }
}

export function winShareFilename(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64)

  return `beyblade-${slug || 'item'}-win.png`
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + r, y)
  context.arcTo(x + width, y, x + width, y + height, r)
  context.arcTo(x + width, y + height, x, y + height, r)
  context.arcTo(x, y + height, x, y, r)
  context.arcTo(x, y, x + width, y, r)
  context.closePath()
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Could not load share-card image: ${src}`))
    image.src = src
  })
}

function drawCoverImage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
  const sourceWidth = width / scale
  const sourceHeight = height / scale
  const sourceX = (image.naturalWidth - sourceWidth) / 2
  const sourceY = (image.naturalHeight - sourceHeight) / 2

  context.drawImage(
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height,
  )
}

function fitLine(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (context.measureText(text).width <= maxWidth) return text
  let fitted = text
  while (fitted.length > 1 && context.measureText(`${fitted}…`).width > maxWidth) {
    fitted = fitted.slice(0, -1)
  }
  return `${fitted.trimEnd()}…`
}

function wrapName(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (context.measureText(candidate).width <= maxWidth || !current) {
      current = candidate
      continue
    }
    lines.push(current)
    current = word
    if (lines.length === 1) break
  }

  if (current && lines.length < 2) lines.push(current)
  const consumed = lines.join(' ').length
  if (consumed < text.trim().length && lines.length > 0) {
    lines[lines.length - 1] = fitLine(
      context,
      text.trim().slice(lines.slice(0, -1).join(' ').length).trim(),
      maxWidth,
    )
  }
  return lines.slice(0, 2).map((line) => fitLine(context, line, maxWidth))
}

function fitNameLayout(
  context: CanvasRenderingContext2D,
  text: string,
): { fontSize: number; lineHeight: number; lines: string[] } {
  for (
    let fontSize = NAME_MAX_FONT_SIZE;
    fontSize >= NAME_MIN_FONT_SIZE;
    fontSize -= 2
  ) {
    context.font = `700 ${fontSize}px "Space Grotesk", sans-serif`
    if (context.measureText(text).width <= NAME_MAX_WIDTH) {
      return { fontSize, lineHeight: fontSize + 7, lines: [text] }
    }
  }

  context.font = `700 ${NAME_MIN_FONT_SIZE}px "Space Grotesk", sans-serif`
  return {
    fontSize: NAME_MIN_FONT_SIZE,
    lineHeight: NAME_MIN_FONT_SIZE + 7,
    lines: wrapName(context, text, NAME_MAX_WIDTH),
  }
}

function fitCollectionLayout(
  context: CanvasRenderingContext2D,
  text: string,
): { lineHeight: number; lines: string[] } {
  context.font = `600 ${COLLECTION_FONT_SIZE}px "Space Grotesk", sans-serif`
  return {
    lineHeight: COLLECTION_LINE_HEIGHT,
    lines: wrapName(context, text, NAME_MAX_WIDTH),
  }
}

function drawDetail(
  context: CanvasRenderingContext2D,
  label: string,
  valueLines: string[],
  x: number,
  y: number,
) {
  context.fillStyle = 'rgba(243, 239, 205, 0.58)'
  context.font = '700 17px "Space Grotesk", sans-serif'
  context.letterSpacing = '2px'
  context.fillText(label.toUpperCase(), x, y)
  context.letterSpacing = '0px'
  context.fillStyle = BRAND_IVORY
  context.font = `600 ${COLLECTION_FONT_SIZE}px "Space Grotesk", sans-serif`
  valueLines.forEach((line, index) => {
    context.fillText(line, x, y + 34 + index * COLLECTION_LINE_HEIGHT)
  })
}

function drawTier(
  context: CanvasRenderingContext2D,
  tier: GachaResult['tier'],
  y: number,
) {
  const label = `“${tier.toUpperCase()}”`
  let fontSize = 50

  context.save()
  do {
    context.font = `500 ${fontSize}px "Space Grotesk", sans-serif`
    fontSize -= 2
  } while (fontSize >= 38 && context.measureText(label).width > TIER_MAX_WIDTH)

  context.lineJoin = 'round'
  context.lineWidth = 1.5
  context.strokeStyle = 'rgba(255, 201, 25, 0.82)'
  context.fillStyle = 'rgba(4, 9, 6, 0.4)'
  context.fillText(label, TIER_X, y)
  context.strokeText(label, TIER_X, y)
  context.restore()
}

function drawPackFallback(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const gradient = context.createLinearGradient(x, y, x + width, y + height)
  gradient.addColorStop(0, '#173e23')
  gradient.addColorStop(1, '#07100a')
  roundedRect(context, x, y, width, height, 16)
  context.fillStyle = gradient
  context.fill()
  context.strokeStyle = BRAND_GOLD
  context.lineWidth = 2
  context.stroke()
  context.fillStyle = BRAND_GOLD
  context.font = '800 24px "Space Grotesk", sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText('PACK', x + width / 2, y + height / 2)
  context.textAlign = 'left'
  context.textBaseline = 'alphabetic'
}

function drawFallbackArtwork(
  context: CanvasRenderingContext2D,
  result: GachaResult,
  x: number,
  y: number,
  size: number,
) {
  const gradient = context.createLinearGradient(x, y, x + size, y + size)
  gradient.addColorStop(0, '#245f32')
  gradient.addColorStop(1, '#0c160f')
  context.fillStyle = gradient
  context.fillRect(x, y, size, size)
  context.fillStyle = BRAND_GOLD
  context.font = '700 112px "Space Grotesk", sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(result.nft.name.trim().charAt(0).toUpperCase() || 'J', x + size / 2, y + size / 2)
  context.textAlign = 'left'
  context.textBaseline = 'alphabetic'
}

export async function createWinShareCard(
  result: GachaResult,
  options: WinShareCardOptions = {},
): Promise<Blob> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready
  }

  const canvas = document.createElement('canvas')
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available in this browser.')

  const fallbackBackground = context.createLinearGradient(
    0,
    0,
    CARD_WIDTH,
    CARD_HEIGHT,
  )
  fallbackBackground.addColorStop(0, '#07100a')
  fallbackBackground.addColorStop(1, '#184623')
  context.fillStyle = fallbackBackground
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  try {
    const stage = await loadImage('/brand/stadium/stadium-composite.webp')
    drawCoverImage(context, stage, 0, 0, CARD_WIDTH, CARD_HEIGHT)
  } catch {
    // The branded gradient above remains as a resilient offline fallback.
  }

  const textScrim = context.createLinearGradient(0, 0, CARD_WIDTH, 0)
  textScrim.addColorStop(0, 'rgba(4, 9, 6, 0.92)')
  textScrim.addColorStop(0.46, 'rgba(4, 9, 6, 0.78)')
  textScrim.addColorStop(0.68, 'rgba(4, 9, 6, 0.34)')
  textScrim.addColorStop(1, 'rgba(4, 9, 6, 0.48)')
  context.fillStyle = textScrim
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  const lowerVignette = context.createLinearGradient(0, 270, 0, CARD_HEIGHT)
  lowerVignette.addColorStop(0, 'rgba(3, 8, 5, 0)')
  lowerVignette.addColorStop(1, 'rgba(3, 8, 5, 0.72)')
  context.fillStyle = lowerVignette
  context.fillRect(0, 270, CARD_WIDTH, CARD_HEIGHT - 270)

  const glow = context.createRadialGradient(920, 315, 32, 920, 315, 390)
  glow.addColorStop(0, 'rgba(255, 201, 25, 0.2)')
  glow.addColorStop(0.48, 'rgba(255, 201, 25, 0.08)')
  glow.addColorStop(1, 'rgba(255, 201, 25, 0)')
  context.fillStyle = glow
  context.fillRect(560, 0, 640, CARD_HEIGHT)

  const artworkX = 682
  const artworkY = 58
  const artworkSize = 500
  context.save()
  context.shadowColor = 'rgba(0, 0, 0, 0.48)'
  context.shadowBlur = 38
  context.shadowOffsetY = 16
  roundedRect(context, artworkX, artworkY, artworkSize, artworkSize, 28)
  context.fillStyle = '#0b100d'
  context.fill()
  context.restore()

  context.save()
  roundedRect(context, artworkX, artworkY, artworkSize, artworkSize, 28)
  context.clip()
  try {
    const artwork = await loadImage(
      proxiedImageUrl(
        nftImageVariantUrl(result.nft.image || '/placeholder.jpg', 'large'),
      ),
    )
    drawCoverImage(context, artwork, artworkX, artworkY, artworkSize, artworkSize)
  } catch {
    drawFallbackArtwork(context, result, artworkX, artworkY, artworkSize)
  }
  const artworkShade = context.createLinearGradient(0, artworkY + 350, 0, artworkY + artworkSize)
  artworkShade.addColorStop(0, 'rgba(0, 0, 0, 0)')
  artworkShade.addColorStop(1, 'rgba(0, 0, 0, 0.42)')
  context.fillStyle = artworkShade
  context.fillRect(artworkX, artworkY, artworkSize, artworkSize)
  context.restore()

  roundedRect(context, artworkX, artworkY, artworkSize, artworkSize, 28)
  context.strokeStyle = 'rgba(255, 201, 25, 0.72)'
  context.lineWidth = 3
  context.stroke()

  const nameLayout = fitNameLayout(context, result.nft.name)
  const collectionLayout = result.collection
    ? fitCollectionLayout(context, result.collection.name)
    : null
  const { collectionY, packY, packHeight, tierY } = shareCardLowerLayout(
    nameLayout.lines.length,
    nameLayout.lineHeight,
    collectionLayout?.lines.length ?? 0,
    !!collectionLayout,
  )

  const pack = getPack(result.pack)
  const packImage = options.packImage ?? pack?.image
  const packX = LEFT_COLUMN_X
  const packWidth = Math.round(packHeight * (2 / 3))

  context.save()
  context.shadowColor = 'rgba(0, 0, 0, 0.72)'
  context.shadowBlur = 30
  context.shadowOffsetY = 14
  try {
    if (!packImage) throw new Error('No pack image is available.')
    const packArtwork = await loadImage(packImage)
    context.drawImage(packArtwork, packX, packY, packWidth, packHeight)
  } catch {
    drawPackFallback(context, packX, packY, packWidth, packHeight)
  }
  context.restore()

  try {
    const logo = await loadImage('/brand/logo-gold.svg')
    context.drawImage(logo, 62, 50, 58, 58)
  } catch {
    context.fillStyle = BRAND_GOLD
    context.fillRect(62, 50, 58, 58)
  }
  context.fillStyle = BRAND_IVORY
  context.font = '700 31px "Space Grotesk", sans-serif'
  context.fillText('BEYBLADE X', 138, 91)

  context.fillStyle = 'rgba(243, 239, 205, 0.62)'
  context.font = '600 21px "Space Grotesk", sans-serif'
  context.fillText('I PULLED', LEFT_COLUMN_X, 174)
  context.fillStyle = BRAND_IVORY
  context.font = `700 ${nameLayout.fontSize}px "Space Grotesk", sans-serif`
  nameLayout.lines.forEach((line, index) => {
    context.fillText(
      line,
      LEFT_COLUMN_X,
      NAME_BASELINE_Y + index * nameLayout.lineHeight,
    )
  })

  if (collectionLayout) {
    drawDetail(
      context,
      'Collection',
      collectionLayout.lines,
      LEFT_COLUMN_X,
      collectionY,
    )
  }
  drawTier(context, result.tier, tierY)

  context.fillStyle = 'rgba(243, 239, 205, 0.55)'
  context.font = '500 18px "Space Grotesk", sans-serif'
  context.fillText('beyoracle.com/gacha', 62, 627)
  context.textAlign = 'center'
  context.fillText('Let it rip! Enter the stadium.', artworkX + artworkSize / 2, 627)
  context.textAlign = 'left'

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not generate the share card.'))
    }, 'image/png')
  })
}
