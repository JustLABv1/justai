// Package voiceid tells the voices of a few people apart. It turns speech into
// a voiceprint, 256 numbers that are close together for the same voice, and
// runs in the backend itself: no GPU, no other service.
//
// The network is Resemblyzer's speaker encoder (Resemble AI, Apache License 2.0,
// see LICENSE.resemblyzer), its weights kept as 16-bit floats in encoder.bin:
// three LSTM layers over mel frames, trained with the GE2E loss.
//
// It is made for a household. It is no proof of who somebody is: a similar
// voice, or a recording, passes for the person.
package voiceid

import (
	_ "embed"
	"encoding/binary"
	"math"
	"math/cmplx"
	"runtime"
	"sync"
	"time"
)

const (
	// Rate is the sample rate of the speech Print takes: 16-bit mono.
	Rate = 16000
	// Size is how many numbers a voiceprint has.
	Size = 256

	window   = Rate * 25 / 1000
	hop      = Rate / 100
	mels     = 40
	layers   = 3
	partial  = 160 // frames the network was trained on at a time
	stride   = 80
	leastRun = partial * 3 / 4
)

//go:embed encoder.bin
var encoderWeights []byte

type lstm struct {
	in     int
	wx, wh []float32 // 4*Size rows (input, forget, cell, output gate) by in and by Size
	bias   []float32
}

type encoder struct {
	layers  [layers]lstm
	out     []float32
	outBias []float32
}

var network = sync.OnceValue(func() *encoder {
	rest := encoderWeights
	take := func(n int) []float32 {
		values := make([]float32, n)
		for index := range values {
			values[index] = half(binary.LittleEndian.Uint16(rest[index*2:]))
		}
		rest = rest[n*2:]
		return values
	}
	e := &encoder{}
	for index := range e.layers {
		in := Size
		if index == 0 {
			in = mels
		}
		layer := lstm{in: in, wx: take(4 * Size * in), wh: take(4 * Size * Size), bias: take(4 * Size)}
		for row, value := range take(4 * Size) {
			layer.bias[row] += value // PyTorch keeps two
		}
		e.layers[index] = layer
	}
	e.out, e.outBias = take(Size*Size), take(Size)
	return e
})

// half is a 16-bit float.
func half(bits uint16) float32 {
	sign, exponent, fraction := float64(1), int(bits>>10&0x1f), float64(bits&0x3ff)/1024
	if bits>>15 == 1 {
		sign = -1
	}
	if exponent == 0 {
		return float32(sign * math.Ldexp(fraction, -14))
	}
	return float32(sign * math.Ldexp(1+fraction, exponent-15))
}

// Print is the voiceprint of whoever speaks in pcm (16-bit little-endian mono at
// Rate), and how much speech there was to go by. It is nil when there was too
// little of it.
func Print(pcm []byte) (print []float32, speech time.Duration) {
	samples := voiced(pcm)
	speech = time.Duration(len(samples)) * time.Second / Rate
	frames := spectrogram(samples)
	if len(frames) < leastRun {
		return nil, speech
	}
	starts := []int{0}
	for at := stride; at+leastRun <= len(frames); at += stride {
		starts = append(starts, at)
	}
	parts := make([][]float32, len(starts))
	slots := make(chan struct{}, max(1, runtime.GOMAXPROCS(0)))
	var work sync.WaitGroup
	for index, start := range starts {
		work.Add(1)
		slots <- struct{}{}
		go func() {
			defer func() { <-slots; work.Done() }()
			parts[index] = network().run(frames[start:min(start+partial, len(frames))])
		}()
	}
	work.Wait()
	return Mean(parts...), speech
}

// Mean is the voiceprint of several of the same voice.
func Mean(prints ...[]float32) []float32 {
	sum := make([]float32, Size)
	for _, print := range prints {
		for index, value := range print {
			sum[index] += value
		}
	}
	return normalized(sum)
}

// Similarity is 1 for the same voiceprint. Different people are at about 0.6,
// since the numbers are never negative.
func Similarity(a, b []float32) float64 {
	if len(a) != len(b) {
		return 0
	}
	var dot, lengthA, lengthB float64
	for index := range a {
		dot += float64(a[index]) * float64(b[index])
		lengthA += float64(a[index]) * float64(a[index])
		lengthB += float64(b[index]) * float64(b[index])
	}
	if lengthA == 0 || lengthB == 0 {
		return 0
	}
	return dot / math.Sqrt(lengthA*lengthB)
}

func normalized(values []float32) []float32 {
	var sum float64
	for _, value := range values {
		sum += float64(value) * float64(value)
	}
	if sum > 0 {
		scale := float32(1 / math.Sqrt(sum))
		for index := range values {
			values[index] *= scale
		}
	}
	return values
}

func (e *encoder) run(frames [][]float32) []float32 {
	var hidden, cell [layers][]float32
	for index := range hidden {
		hidden[index], cell[index] = make([]float32, Size), make([]float32, Size)
	}
	gates := make([]float32, 4*Size)
	for _, frame := range frames {
		input := frame
		for index := range e.layers {
			e.layers[index].step(input, hidden[index], cell[index], gates)
			input = hidden[index]
		}
	}
	out := make([]float32, Size)
	for row := range out {
		out[row] = max(0, dot(e.out[row*Size:(row+1)*Size], hidden[layers-1])+e.outBias[row])
	}
	return normalized(out)
}

func (l *lstm) step(input, hidden, cell, gates []float32) {
	for row := range gates {
		gates[row] = l.bias[row] + dot(l.wx[row*l.in:(row+1)*l.in], input) + dot(l.wh[row*Size:(row+1)*Size], hidden)
	}
	for index := range cell {
		in, forget, out := sigmoid(gates[index]), sigmoid(gates[Size+index]), sigmoid(gates[3*Size+index])
		cell[index] = forget*cell[index] + in*float32(math.Tanh(float64(gates[2*Size+index])))
		hidden[index] = out * float32(math.Tanh(float64(cell[index])))
	}
}

func sigmoid(value float32) float32 { return float32(1 / (1 + math.Exp(-float64(value)))) }

func dot(a, b []float32) float32 {
	b = b[:len(a)]
	var s0, s1, s2, s3 float32
	index := 0
	for ; index+4 <= len(a); index += 4 {
		s0 += a[index] * b[index]
		s1 += a[index+1] * b[index+1]
		s2 += a[index+2] * b[index+2]
		s3 += a[index+3] * b[index+3]
	}
	for ; index < len(a); index++ {
		s0 += a[index] * b[index]
	}
	return s0 + s1 + s2 + s3
}

// voiced is pcm without its silences, at the level the network was trained on.
func voiced(pcm []byte) []float64 {
	const block = Rate * 30 / 1000
	count := len(pcm) / 2 / block
	if count == 0 {
		return nil
	}
	samples := make([]float64, count*block)
	for index := range samples {
		samples[index] = float64(int16(binary.LittleEndian.Uint16(pcm[index*2:]))) / 32768
	}
	power := make([]float64, count)
	loudest := 0.0
	for index := range power {
		for _, value := range samples[index*block : (index+1)*block] {
			power[index] += value * value / block
		}
		loudest = max(loudest, power[index])
	}
	// Speech is within 30 dB of its loudest part. A pause within a sentence is
	// kept, as the network has heard them.
	keep := make([]bool, count)
	for index := range power {
		if power[index] > loudest/1000 && power[index] > 1e-8 {
			for near := max(0, index-3); near <= min(count-1, index+3); near++ {
				keep[near] = true
			}
		}
	}
	kept := make([]float64, 0, len(samples))
	total := 0.0
	for index := range keep {
		if keep[index] {
			kept = append(kept, samples[index*block:(index+1)*block]...)
			total += power[index] * block
		}
	}
	if total == 0 {
		return nil
	}
	const level = 0.0316 // -30 dBFS
	if scale := level / math.Sqrt(total/float64(len(kept))); scale > 1 {
		for index := range kept {
			kept[index] *= scale
		}
	}
	return kept
}

// spectrogram is the power in each mel band every 10 ms.
func spectrogram(samples []float64) [][]float32 {
	if len(samples) < window {
		return nil
	}
	padded := make([]float64, len(samples)+window)
	copy(padded[window/2:], samples)
	filters, shape, transform := melFilters(), hann(), dft()
	frames := make([][]float32, 1+len(samples)/hop)
	spectrum := make([]complex128, window)
	for at := range frames {
		for index := range spectrum {
			spectrum[index] = complex(padded[at*hop+index]*shape[index], 0)
		}
		bins := transform.run(spectrum)
		frame := make([]float32, mels)
		for band := range frame {
			var sum float64
			for _, part := range filters[band] {
				size := cmplx.Abs(bins[part.bin])
				sum += part.weight * size * size
			}
			frame[band] = float32(sum)
		}
		frames[at] = frame
	}
	return frames
}

var hann = sync.OnceValue(func() []float64 {
	shape := make([]float64, window)
	for index := range shape {
		shape[index] = 0.5 - 0.5*math.Cos(2*math.Pi*float64(index)/window)
	}
	return shape
})

// fourier is a transform of any length made of small factors: 400 is 2⁴·5².
type fourier struct{ roots []complex128 }

var dft = sync.OnceValue(func() *fourier {
	roots := make([]complex128, window)
	for index := range roots {
		roots[index] = cmplx.Rect(1, -2*math.Pi*float64(index)/window)
	}
	return &fourier{roots}
})

func (f *fourier) run(values []complex128) []complex128 {
	out := make([]complex128, len(values))
	f.split(values, 1, out)
	return out
}

func (f *fourier) split(in []complex128, step int, out []complex128) {
	n := len(out)
	if n == 1 {
		out[0] = in[0]
		return
	}
	factor := 2
	for n%factor != 0 {
		factor++
	}
	size := n / factor
	for part := range factor {
		f.split(in[part*step:], step*factor, out[part*size:(part+1)*size])
	}
	var held [5]complex128
	turn := len(f.roots) / n
	for index := range size {
		for part := range factor {
			held[part] = out[part*size+index]
		}
		for row := range factor {
			at := row*size + index
			var sum complex128
			for part := range factor {
				sum += held[part] * f.roots[part*at*turn%len(f.roots)]
			}
			out[at] = sum
		}
	}
}

type melPart struct {
	bin    int
	weight float64
}

// melFilters are the triangles librosa uses: Slaney's scale, each of equal area.
var melFilters = sync.OnceValue(func() [][]melPart {
	const linear, bend = 200.0 / 3, 1000.0
	step := math.Log(6.4) / 27
	hertz := func(mel float64) float64 {
		if mel < bend/linear {
			return mel * linear
		}
		return bend * math.Exp(step*(mel-bend/linear))
	}
	top := bend/linear + math.Log(Rate/2/bend)/step
	edges := make([]float64, mels+2)
	for index := range edges {
		edges[index] = hertz(top * float64(index) / (mels + 1))
	}
	filters := make([][]melPart, mels)
	for band := range filters {
		low, middle, high := edges[band], edges[band+1], edges[band+2]
		for bin := 0; bin <= window/2; bin++ {
			at := float64(bin) * Rate / window
			weight := min((at-low)/(middle-low), (high-at)/(high-middle)) * 2 / (high - low)
			if weight > 0 {
				filters[band] = append(filters[band], melPart{bin, weight})
			}
		}
	}
	return filters
})
