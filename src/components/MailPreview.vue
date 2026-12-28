<template>
  <!-- An email as the reader gets it. The sandbox has no allow-scripts, so nothing in the design can run. -->
  <iframe ref="f" class="mp" title="Email preview" sandbox="allow-same-origin" :srcdoc="doc" :style="{ height: height + 'px' }" @load="fit"></iframe>
</template>

<script>
export default {
  props: { html: { type: String, default: '' } },
  data() { return { height: 320 }; },
  computed: {
    doc() { return `<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow-wrap:anywhere}img{max-width:100%}</style>${this.html}`; }
  },
  mounted() {
    // The width changes with the window or the popup, and the height with it
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(this.$refs.f);
  },
  beforeUnmount() { this.ro?.disconnect(); },
  methods: {
    fit() {
      const body = this.$refs.f?.contentDocument?.body;
      if (body?.scrollHeight) this.height = body.scrollHeight;
    }
  }
};
</script>

<style scoped>
.mp { display: block; width: 100%; border: 0; background: #fff; }
</style>
