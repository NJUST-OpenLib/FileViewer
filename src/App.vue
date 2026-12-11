<script setup>
import { ref, computed } from 'vue'
import HomeView from './components/HomeView.vue'
import PreviewView from './components/PreviewView.vue'

// 入口只有两个：autoview.html 为预览页，其余按首页处理。
// 调用方式保持 autoview.html?url=<编码后的文件地址>，与旧版本一致。
function readRoute() {
  const params = new URLSearchParams(window.location.search)
  const isPreview = /autoview\.html?$/i.test(window.location.pathname)
  return {
    mode: isPreview ? 'preview' : 'home',
    url: params.get('url') || '',
    name: params.get('name') || '',
    proxy: params.get('proxy') || '',
    embed: params.get('embed') === '1' || params.get('embed') === 'true'
  }
}

const route = ref(readRoute())

function open(url) {
  window.location.assign('autoview.html?url=' + encodeURIComponent(url))
}

function goHome() {
  window.location.assign('index.html')
}

const isHome = computed(() => route.value.mode === 'home')
</script>

<template>
  <HomeView v-if="isHome" @open="open" />
  <PreviewView
    v-else
    :url="route.url"
    :name="route.name"
    :proxy="route.proxy"
    :embed="route.embed"
    @home="goHome"
    @open="open"
  />
</template>
