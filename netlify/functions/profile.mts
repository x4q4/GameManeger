import { XMLParser } from 'fast-xml-parser'
import { steamAvatar, steamId, type Statistics, type Match } from '../../src/model.js'

async function load(url: string, xml = false) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6500) })
    if (!response.ok) return null
    if (!xml) return await response.json()
    const text = await response.text()
    if (!text.startsWith('<?xml')) return null
    return new XMLParser({ parseTagValue: false, ignoreAttributes: false, processEntities: false }).parse(text)
  } catch {
    return null
  }
}

export default async function profile(request: Request) {
  const input = new URL(request.url).searchParams.get('id')?.trim() ?? ''
  const path = input.match(/^(?:https?:\/\/)?steamcommunity\.com\/(profiles|id)\/([\w-]{2,64})\/?(?:[?#].*)?$/i)
  const numeric = steamId.safeParse(path?.[2] || input)
  if (!numeric.success && path?.[1] !== 'id') {
    return Response.json({ error: 'Укажите ссылку на профиль Steam или 17 цифр SteamID64.' }, { status: 400 })
  }
  const target = numeric.success ? `profiles/${numeric.data}` : `id/${path![2]}`
  const data = await load(`https://steamcommunity.com/${target}/?xml=1`, true)
  const user = data?.profile
  if (!user || !steamId.safeParse(user.steamID64).success || typeof user.steamID !== 'string') {
    return Response.json({ error: 'Не удалось получить профиль Steam. Проверьте ссылку или добавьте аккаунт вручную.' }, { status: 404 })
  }
  const id = user.steamID64
  const opendota = `https://api.opendota.com/api/players/${BigInt(id) - 76561197960265728n}`
  const [player, results, matches, heroes, counter] = await Promise.all([
    load(opendota), load(`${opendota}/wl`), load(`${opendota}/recentMatches`), load('https://api.opendota.com/api/heroes'),
    load(`https://steamcommunity.com/profiles/${id}/stats/CSGO/?xml=1`, true),
  ])
  const dota: Statistics = {}
  const cs: Statistics = {}
  const played = user.mostPlayedGames?.mostPlayedGame
  for (const game of [played].flat()) {
    const hours = Math.round(Number(game?.hoursOnRecord?.replaceAll(',', '')))
    if (!Number.isFinite(hours)) continue
    if (game.gameName === 'Dota 2') dota.hours = hours
    if (game.gameName === 'Counter-Strike 2') cs.hours = hours
  }
  const details = counter?.playerstats
  if (details?.privacyState === 'public' && details.player?.steamID64 === id) {
    const hours = Math.round(Number(details.stats?.hoursPlayed))
    if (hours > 0) cs.hours = hours
    if (details.achievements?.achievement) {
      cs.achievements = [details.achievements.achievement].flat().filter(item => item['@_closed'] === '1').length
    }
  }
  if (player?.rank_tier) dota.rank = player.rank_tier
  if (Number.isInteger(results?.win) && Number.isInteger(results?.lose) && results.win + results.lose > 0) {
    dota.wins = results.win
    dota.matches = results.win + results.lose
  }
  const recent: Match[] = []
  for (const match of Array.isArray(matches) ? matches.slice(0, 20) : []) {
    const hero = Array.isArray(heroes) && heroes.find(entry => entry.id === match.hero_id)
    recent.push({ game: 'dota', label: hero?.localized_name || `Герой №${match.hero_id}`, externalId: String(match.match_id),
      date: match.start_time * 1000, seconds: match.duration, win: (match.player_slot < 128) === match.radiant_win,
      kills: match.kills, deaths: match.deaths, assists: match.assists })
  }
  if (recent.length) {
    const total = (key: 'kills' | 'deaths' | 'assists') => recent.reduce((sum, match) => sum + match[key], 0)
    dota.ratio = (total('kills') + total('assists')) / Math.max(1, total('deaths'))
  }
  return Response.json({ steamId: id, name: user.steamID.trim().slice(0, 64) || id,
    avatar: steamAvatar.safeParse(user.avatarFull).data,
    status: user.privacyState === 'public' && ['online', 'offline', 'in-game'].includes(user.onlineState) ? user.onlineState : 'unknown',
    playing: user.inGameInfo?.gameName?.slice(0, 72), dota, cs, recent, updated: Date.now(),
  })
}

export const config = { path: '/api/profile' }
