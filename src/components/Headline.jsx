import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { useQuality } from '../lib/quality'

export function Words({ text }) {
  return text.split(' ').map((w, i, all) => (
    <span key={i}>
      <span className="w">
        <span className="wi">{w}</span>
      </span>
      {i < all.length - 1 ? ' ' : null}
    </span>
  ))
}

// Two-tone headline: heavy black line, then a red italic punchline.
// With `reveal`, the words rise into place when the headline scrolls into view.
export function Headline({ as: Tag = 'h2', a, b, className = '', reveal = true, id }) {
  const ref = useRef(null)
  const { reduced } = useQuality()
  useGSAP(
    () => {
      if (!reveal || reduced) return
      gsap.from(ref.current.querySelectorAll('.wi'), {
        yPercent: 185,
        rotate: 4,
        duration: 1.05,
        ease: 'power4.out',
        stagger: 0.06,
        scrollTrigger: { trigger: ref.current, start: 'top 85%', once: true },
      })
    },
    { scope: ref },
  )
  return (
    <Tag ref={ref} className={`headline ${className}`} id={id}>
      <span className="line-a">
        <Words text={a} />
      </span>
      <span className="line-b">
        <Words text={b} />
      </span>
    </Tag>
  )
}
