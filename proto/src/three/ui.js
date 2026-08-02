// TOD/weather switches + info card — ported from index.html's #sw-group /
// #info-card markup and handlers, but gated behind ?dev. In the merged game
// these aren't player-controllable (time of day / weather come from each
// plot's clock), so they only survive here as test affordances.
export function createUISystem({ devMode, weather }) {
  if (!devMode) {
    return {
      updateBtnTOD() {},
      updateBtnWeather() {},
      dispose() {},
    }
  }

  const root = document.createElement('div')
  root.id = 'three-toy-ui-root'
  document.body.appendChild(root)

  root.innerHTML = `
    <div id="sw-group">
      <div class="sw" id="sw-tod" role="switch" aria-label="day / night">
        <div class="sw-track"></div>
        <div class="sw-icons">
          <div class="sw-icon sw-icon-a">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="4"/>
              <path d="M12 2v2"/><path d="M12 20v2"/>
              <path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/>
              <path d="M2 12h2"/><path d="M20 12h2"/>
              <path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>
            </svg>
          </div>
          <div class="sw-icon sw-icon-b">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>
            </svg>
          </div>
        </div>
      </div>
      <div class="sw" id="sw-weather" role="switch" aria-label="clear / rain">
        <div class="sw-track"></div>
        <div class="sw-icons">
          <div class="sw-icon sw-icon-a">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/>
              <path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/>
              <path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/>
              <path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>
            </svg>
          </div>
          <div class="sw-icon sw-icon-b">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 17.58A5 5 0 0 0 18 8h-1.26A8 8 0 1 0 4 16.25"/>
              <line x1="8" y1="16" x2="8" y2="22"/><line x1="12" y1="14" x2="12" y2="20"/><line x1="16" y1="16" x2="16" y2="22"/>
            </svg>
          </div>
        </div>
      </div>
      <button class="ui-btn" id="btn-info" aria-label="Information">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <path d="M12 16v-4"/><path d="M12 8h.01"/>
        </svg>
      </button>
    </div>
    <div id="info-card">
      <p><strong>Touch Grass</strong><br>
         Created by <a href="https://shrumezuo.com" target="_blank">Shrume Zuo</a></p>
      <p>Hover to touch grass<br>
         LMB click to cut grass</p>
      <p>Ambient sound by:<br>
         <a href="https://pixabay.com/users/capaholiczsfx-52209270/?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=446356" target="_blank">Justyn Britton</a><br>
         <a href="https://pixabay.com/users/freesound_community-46691455/?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=17064" target="_blank">freesound_community</a><br>
         <a href="https://pixabay.com/users/boons_freak-39857343/?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=188158" target="_blank">Pig Bank - Mood</a></p>
    </div>
  `

  const infoCard = root.querySelector('#info-card')
  const btnInfo = root.querySelector('#btn-info')
  const swGroup = root.querySelector('#sw-group')
  const swTod = root.querySelector('#sw-tod')
  const swWeather = root.querySelector('#sw-weather')

  function infoCardOpen() {
    return infoCard.classList.contains('visible') ||
           infoCard.classList.contains('opening')
  }
  function showInfoCard() {
    infoCard.classList.remove('closing')
    infoCard.classList.add('visible', 'opening')
  }
  function hideInfoCard() {
    if (!infoCardOpen() || infoCard.classList.contains('closing')) return
    infoCard.classList.remove('visible', 'opening')
    infoCard.classList.add('closing')
  }

  function onAnimationEnd(e) {
    if (e.target !== infoCard) return
    if (e.animationName === 'cardMorphIn') infoCard.classList.remove('opening')
    else if (e.animationName === 'cardMorphOut') infoCard.classList.remove('closing')
  }
  infoCard.addEventListener('animationend', onAnimationEnd)

  function onBtnInfoClick(e) {
    e.stopPropagation()
    if (infoCard.classList.contains('closing')) {
      infoCard.classList.remove('closing')
      showInfoCard()
      return
    }
    if (infoCardOpen()) hideInfoCard()
    else showInfoCard()
  }
  btnInfo.addEventListener('click', onBtnInfoClick)

  function onDocClick(e) {
    if (!infoCard.contains(e.target) && e.target !== btnInfo) hideInfoCard()
  }
  document.addEventListener('click', onDocClick)

  function onWeatherClick() { weather.toggleWeather() }
  swWeather.addEventListener('click', onWeatherClick)

  function onTodClick() { weather.toggleTOD() }
  swTod.addEventListener('click', onTodClick)

  function updateBtnTOD() {
    swTod.classList.toggle('on', weather.isNight)
    swGroup.classList.toggle('night', weather.isNight)
    btnInfo.classList.toggle('night', weather.isNight)
    infoCard.classList.toggle('night', weather.isNight)
  }

  function updateBtnWeather() {
    swWeather.classList.toggle('on', weather.isRain)
  }

  function dispose() {
    infoCard.removeEventListener('animationend', onAnimationEnd)
    btnInfo.removeEventListener('click', onBtnInfoClick)
    document.removeEventListener('click', onDocClick)
    swWeather.removeEventListener('click', onWeatherClick)
    swTod.removeEventListener('click', onTodClick)
    root.remove()
  }

  return { updateBtnTOD, updateBtnWeather, dispose }
}
