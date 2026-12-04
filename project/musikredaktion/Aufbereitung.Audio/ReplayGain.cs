// ReplayGain-Analyse, C#-Übertragung von gain_analysis.c.
// Copyright (C) 2001-2009 David Robinson und Glen Sawyer.
// LGPL Version 2.1 oder neuer. Änderungen: zustandsgebundene C#-Implementierung.
namespace Aufbereitung.Audio;

public sealed partial class ReplayGain
{
    sealed class Filter(double[] coefficients, bool denormalOffset)
    {
        readonly int order = (coefficients.Length-1)/2;
        readonly double[] input = new double[(coefficients.Length-1)/2];
        readonly double[] output = new double[(coefficients.Length-1)/2];
        public double Add(double value)
        {
            double result = (denormalOffset?1e-10:0) + value*coefficients[0];
            for(int i=0;i<order;i++) { result-=output[i]*coefficients[2*i+1]; result+=input[i]*coefficients[2*i+2]; }
            for(int i=order-1;i>0;i--) { input[i]=input[i-1]; output[i]=output[i-1]; }
            input[0]=value; output[0]=result; return result;
        }
    }
    readonly Filter leftYule, rightYule, leftButter, rightButter;
    readonly int window;
    readonly long[] histogram = new long[12000];
    int samples;
    double sum;
    long windows;
    public ReplayGain(int sampleRate)
    {
        int index=sampleRate switch { 96000=>0,88200=>1,64000=>2,48000=>3,44100=>4,32000=>5,24000=>6,22050=>7,16000=>8,12000=>9,11025=>10,8000=>11,_=>-1 };
        if(index<0) throw new InvalidOperationException("Diese Abtastrate wird für die Pegelanalyse nicht unterstützt.");
        window=(int)Math.Ceiling(sampleRate*0.05);
        leftYule=new(Yule[index],true); rightYule=new(Yule[index],true);
        leftButter=new(Butter[index],false); rightButter=new(Butter[index],false);
    }
    public void Add(double left,double right)
    {
        double l=leftButter.Add(leftYule.Add(left)),r=rightButter.Add(rightYule.Add(right));
        sum+=l*l+r*r; samples++;
        if(samples==window)
        {
            double level=1000*Math.Log10(sum/samples*0.5+1e-37);
            if(!double.IsFinite(level)) throw new InvalidDataException("Ungültiges Ergebnis der Pegelanalyse.");
            int index=Math.Clamp((int)level,0,histogram.Length-1); histogram[index]++;windows++;
            samples=0;sum=0;
        }
    }
    public double Gain()
    {
        if(windows==0) throw new InvalidOperationException("Die MP3 ist zu kurz für eine verlässliche Lautstärkemessung.");
        long upper=(long)Math.Ceiling(windows*0.05);
        for(int i=histogram.Length-1;i>=0;i--)
            if((upper-=histogram[i])<=0) return 64.82-i/100.0;
        throw new InvalidOperationException("Keine Lautstärkemessung verfügbar.");
    }
}
