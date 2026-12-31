// Keep the actual field labels and displayed numbers, ignoring decorative inline marks.
export const metricText=html=>html.replace(/<span class="metric-mark"><svg [^]*?<\/svg><\/span>|<span class="capacity-line" [^>]*><\/span>/g,'');
export const metricValues=html=>Object.fromEntries([...metricText(html).matchAll(/<dt>([^<]+)<\/dt><dd>([^<]+)<\/dd>/g)].map(m=>[m[1],m[2]]));
