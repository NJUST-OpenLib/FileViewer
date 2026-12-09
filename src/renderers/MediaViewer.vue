<script setup>
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'

const props = defineProps({
  bytes: { type: Object, required: true },
  kind: { type: String, default: 'image' },
  name: { type: String, default: '' },
  file: { type: Object, default: null }
})

const src = ref('')
const natural = ref({ w: 0, h: 0 })
const actual = ref(false)
const zoom = ref(1)

const mime = computed(() => {
  if (props.kind === 'svg') return 'image/svg+xml'
  if (props.kind === 'video') return (props.file && props.file.contentType) || 'video/mp4'
  if (props.kind === 'audio') return (props.file && props.file.contentType) || 'audio/mpeg'
  return (props.file && props.file.contentType) || 'image/png'
})

onMounted(() => {
  src.value = URL.createObjectURL(new Blob([props.bytes], { type: mime.value }))
})

onBeforeUnmount(() => {
  if (src.value) URL.revokeObjectURL(src.value)
})

function onImageLoad(e) {
  natural.value = { w: e.target.naturalWidth, h: e.target.naturalHeight }
}

function toggleActual() {
  actual.value = !actual.value
  zoom.value = 1
}

function zoomIn() {
  zoom.value = Math.min(6, zoom.value + 0.25)
}

function zoomOut() {
  zoom.value = Math.max(0.25, zoom.value - 0.25)
}
</script>

<template>
  <div class="media-view" :class="kind">
    <div v-if="kind === 'audio'" class="audio-card">
      <div class="audio-name">{{ name }}</div>
      <audio :src="src" controls preload="metadata"></audio>
    </div>

    <div v-else-if="kind === 'video'" class="video-wrap">
      <video :src="src" controls playsinline preload="metadata"></video>
    </div>

    <div v-else class="image-wrap" :class="{ actual, zoomed: zoom !== 1 }">
      <img :src="src" :alt="name" :style="{ zoom: zoom }" @load="onImageLoad" />
    </div>

    <div v-if="kind === 'image' || kind === 'svg'" class="tools">
      <span class="value info">{{ natural.w }} x {{ natural.h }}</span>
      <span class="sep"></span>
      <button type="button" title="缩小" @click="zoomOut">-</button>
      <span class="value">{{ Math.round(zoom * 100) }}%</span>
      <button type="button" title="放大" @click="zoomIn">+</button>
      <span class="sep"></span>
      <button type="button" :class="{ active: actual }" @click="toggleActual">
        {{ actual ? '适应窗口' : '原始尺寸' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.media-view {
  height: 100%;
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--bg-sunken);
}

.image-wrap {
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  overflow: auto;
}

.image-wrap img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14), 0 8px 24px rgba(0, 0, 0, 0.1);
  background: #fff;
}

.image-wrap.actual {
  display: block;
}

.image-wrap.actual img {
  max-width: none;
  max-height: none;
}

.image-wrap.actual,
.image-wrap.zoomed {
  display: block;
}

.video-wrap {
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  padding: 16px;
  background: #000;
}

.video-wrap video {
  max-width: 100%;
  max-height: 100%;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.audio-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 40px 24px;
}

.audio-name {
  font-size: 14px;
  color: var(--text-dim);
  max-width: 520px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.audio-card audio {
  width: min(520px, 100%);
}

.tools .info {
  font-family: var(--mono);
  min-width: auto;
  padding: 0 6px;
}

.tools button.active {
  color: var(--accent);
  background: var(--accent-soft);
}
</style>
