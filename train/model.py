"""MJCF of the waiter. Frame = the ship: x along the corridor, y to port, z up from the deck.
The ship's motion enters as the gravity vector felt on deck, so floor and walls stand still in this frame."""
import json, math
C = dict(
    dt=0.004, sub=5, a0=0.62, thigh=0.15, shank=0.15, track=0.18, hip_z=-0.06, wheel_r=0.085, wheel_w=0.032,
    bowl_r=0.08, freeboard=0.010, slosh_L=0.058, soup_l=0.60, g=9.81, wall=0.85,
    ship_w=2*math.pi/3.6, ship_z=0.13, ship_cub=3.0, pitch_w=2*math.pi/2.7, pitch_z=0.22, arm_h=1.6,
    slope_max=0.20, wind_heel=0.07, v=0.62, h_hi=0.0, h_lo=0.055)
C['z0'] = C['wheel_r'] + (C['thigh']+C['shank'])*math.cos(C['a0']) - C['hip_z']

def xml(c=C):
    leg = lambda s, n: f'''
      <body name="thigh{n}" pos="0 {s*0.145} {c['hip_z']}">
        <joint name="hip{n}" axis="0 1 0" range="-1.45 0.25" damping="0.25" armature="0.012"/>
        <geom type="capsule" fromto="0 0 0 0 0 {-c['thigh']}" size="0.02" mass="0.28" contype="0" conaffinity="0"/>
        <body name="shank{n}" pos="0 0 {-c['thigh']}">
          <joint name="knee{n}" axis="0 1 0" range="0.1 2.6" damping="0.25" armature="0.012"/>
          <geom type="capsule" fromto="0 0 0 0 0 {-c['shank']}" size="0.016" mass="0.22" contype="0" conaffinity="0"/>
          <body name="wheel{n}" pos="0 {s*(c['track']-0.145)} {-c['shank']}">
            <joint name="wheel{n}" axis="0 1 0" damping="0.004" armature="0.002" limited="false"/>
            <geom name="wheel{n}" type="ellipsoid" size="{c['wheel_r']} {c['wheel_w']} {c['wheel_r']}" mass="0.38" friction="1.0 0.01 0.001"/>
          </body>
        </body>
      </body>'''
    # ellipsoid size order is x y z in the body frame: thin along y = the axle
    m = c['soup_l']
    return f'''<mujoco model="waiter">
  <compiler angle="radian" autolimits="true"/>
  <option timestep="{c['dt']}" integrator="implicitfast" cone="elliptic" impratio="10" iterations="12" ls_iterations="8" gravity="0 0 -9.81"/>
  <default><geom condim="4" solref="0.012 1" solimp="0.95 0.99 0.001"/></default>
  <worldbody>
    <geom name="floor" type="plane" size="0 0 1" contype="1" conaffinity="1"/>
    <geom name="wallL" type="plane" pos="0 {c['wall']} 0" zaxis="0 -1 0" size="0 0 1" friction="0.4 0.01 0.001"/>
    <geom name="wallR" type="plane" pos="0 {-c['wall']} 0" zaxis="0 1 0" size="0 0 1" friction="0.4 0.01 0.001"/>
    <body name="torso" pos="0 0 {c['z0']:.5f}">
      <freejoint name="root"/>
      <geom name="torso" type="ellipsoid" size="0.13 0.135 0.15" mass="3.0" friction="0.5 0.01 0.001"/>
      <geom name="mast" type="capsule" fromto="-0.02 -0.13 0.05 0 0 0.265" size="0.012" mass="0.15" contype="0" conaffinity="0"/>
      {leg(1,'L')}{leg(-1,'R')}
      <body name="gimbal" pos="0 0 0.28">
        <joint name="trayR" axis="1 0 0" range="-0.75 0.75" damping="0.05" armature="0.004"/>
        <geom type="sphere" size="0.012" mass="0.05" contype="0" conaffinity="0"/>
        <body name="tray">
          <joint name="trayP" axis="0 1 0" range="-0.75 0.75" damping="0.05" armature="0.004"/>
          <geom name="tray" type="cylinder" size="0.135 0.005" pos="0 0 0.012" mass="0.22" friction="0.5 0.01 0.001"/>
          <geom name="bowl" type="sphere" size="0.07" pos="0 0 0.07" mass="0.25" friction="0.5 0.01 0.001"/>
          <geom name="soupfix" type="sphere" size="0.03" pos="0 0 0.045" mass="{m*0.5:.3f}" contype="0" conaffinity="0"/>
          <body name="slosh" pos="0 0 {0.055+c['slosh_L']:.4f}">
            <joint name="sx" range="-1.1 1.1" axis="1 0 0" damping="0.0016"/>
            <joint name="sy" range="-1.1 1.1" axis="0 1 0" damping="0.0016"/>
            <geom type="sphere" size="0.02" pos="0 0 {-c['slosh_L']}" mass="{m*0.5:.3f}" contype="0" conaffinity="0"/>
          </body>
        </body>
      </body>
    </body>
  </worldbody>
  <actuator>
    <position name="hipL" joint="hipL" kp="38" kv="1.6" forcerange="-14 14"/>
    <position name="kneeL" joint="kneeL" kp="38" kv="1.6" forcerange="-14 14"/>
    <velocity name="wheelL" joint="wheelL" kv="0.45" forcerange="-4.5 4.5"/>
    <position name="hipR" joint="hipR" kp="38" kv="1.6" forcerange="-14 14"/>
    <position name="kneeR" joint="kneeR" kp="38" kv="1.6" forcerange="-14 14"/>
    <velocity name="wheelR" joint="wheelR" kv="0.45" forcerange="-4.5 4.5"/>
    <position name="trayR" joint="trayR" kp="9" kv="0.45" forcerange="-3 3"/>
    <position name="trayP" joint="trayP" kp="9" kv="0.45" forcerange="-3 3"/>
  </actuator>
</mujoco>'''

if __name__ == '__main__':
    import mujoco
    m = mujoco.MjModel.from_xml_string(xml()); d = mujoco.MjData(m)
    print('nq', m.nq, 'nv', m.nv, 'nu', m.nu, 'mass', m.body_mass.sum(), C['z0'])
    print([mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_JOINT, i) for i in range(m.njnt)], m.jnt_qposadr)
    from mujoco import rollout; print(rollout.Rollout.rollout.__doc__[:1500])
